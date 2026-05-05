import { Pool } from "pg";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
	console.error("DATABASE_URL not set");
	process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });

interface ColumnRow {
	table_name: string;
	column_name: string;
	data_type: string;
	udt_name: string;
	character_maximum_length: number | null;
	numeric_precision: number | null;
	numeric_scale: number | null;
	is_nullable: string;
	column_default: string | null;
	ordinal_position: number;
}

interface ConstraintRow {
	table_name: string;
	constraint_name: string;
	constraint_type: string;
}

interface KeyColumnRow {
	table_name: string;
	constraint_name: string;
	column_name: string;
	ordinal_position: number;
}

interface RefConstraintRow {
	constraint_name: string;
	table_name: string;
	foreign_table_name: string;
	foreign_column_name: string;
	update_rule: string;
	delete_rule: string;
}

interface IndexRow {
	tablename: string;
	indexname: string;
	indexdef: string;
}

function buildType(row: ColumnRow): string {
	const {
		data_type,
		udt_name,
		character_maximum_length,
		numeric_precision,
		numeric_scale,
	} = row;

	if (data_type === "character varying") {
		return character_maximum_length
			? `VARCHAR(${character_maximum_length})`
			: "VARCHAR";
	}
	if (data_type === "character") {
		return character_maximum_length
			? `CHAR(${character_maximum_length})`
			: "CHAR";
	}
	if (data_type === "timestamp with time zone") return "TIMESTAMPTZ";
	if (data_type === "timestamp without time zone") return "TIMESTAMP";
	if (data_type === "time with time zone") return "TIMETZ";
	if (data_type === "time without time zone") return "TIME";
	if (data_type === "double precision") return "FLOAT8";
	if (data_type === "real") return "FLOAT4";
	if (data_type === "numeric" && numeric_precision != null) {
		return numeric_scale != null && numeric_scale > 0
			? `NUMERIC(${numeric_precision},${numeric_scale})`
			: `NUMERIC(${numeric_precision})`;
	}
	if (data_type === "ARRAY") return `${udt_name}[]`;
	// Default: uppercase the type name
	return udt_name.toUpperCase();
}

function cleanDefault(def: string | null): string | null {
	if (!def) return null;
	// Remove type casting like 'value'::character varying
	let cleaned = def.replace(/::[a-z_ ]+(\[\])?$/i, "");
	// Replace gen_random_uuid() (may have schema prefix)
	cleaned = cleaned.replace(
		/^public\.gen_random_uuid\(\)$/,
		"gen_random_uuid()",
	);
	cleaned = cleaned.replace(
		/^extensions\.gen_random_uuid\(\)$/,
		"gen_random_uuid()",
	);
	return cleaned;
}

async function main() {
	// 1. Fetch columns
	const colsResult = await pool.query<ColumnRow>(`
    SELECT table_name, column_name, data_type, udt_name,
           character_maximum_length, numeric_precision, numeric_scale,
           is_nullable, column_default, ordinal_position
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name NOT LIKE '\\_%'
    ORDER BY table_name, ordinal_position
  `);

	// 2. Fetch constraints
	const consResult = await pool.query<ConstraintRow>(`
    SELECT tc.table_name, tc.constraint_name, tc.constraint_type
    FROM information_schema.table_constraints tc
    WHERE tc.table_schema = 'public' AND tc.table_name NOT LIKE '\\_%'
    ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name
  `);

	// 3. Fetch key column usage (for PK / UNIQUE / FK columns)
	const keyColsResult = await pool.query<KeyColumnRow>(`
    SELECT kcu.table_name, kcu.constraint_name, kcu.column_name, kcu.ordinal_position
    FROM information_schema.key_column_usage kcu
    JOIN information_schema.table_constraints tc
      ON kcu.constraint_name = tc.constraint_name
     AND kcu.table_schema = tc.table_schema
     AND kcu.table_name = tc.table_name
    WHERE kcu.table_schema = 'public' AND kcu.table_name NOT LIKE '\\_%'
    ORDER BY kcu.table_name, kcu.constraint_name, kcu.ordinal_position
  `);

	// 4. Fetch referential constraints (FK details)
	const refResult = await pool.query<RefConstraintRow>(`
    SELECT rc.constraint_name,
           kcu1.table_name,
           kcu2.table_name AS foreign_table_name,
           kcu2.column_name AS foreign_column_name,
           rc.update_rule,
           rc.delete_rule
    FROM information_schema.referential_constraints rc
    JOIN information_schema.key_column_usage kcu1
      ON rc.constraint_name = kcu1.constraint_name
     AND rc.constraint_schema = kcu1.constraint_schema
    JOIN information_schema.key_column_usage kcu2
      ON rc.unique_constraint_name = kcu2.constraint_name
     AND rc.unique_constraint_schema = kcu2.constraint_schema
    WHERE rc.constraint_schema = 'public'
    ORDER BY kcu1.table_name, rc.constraint_name
  `);

	// 5. Fetch indexes (excluding PK/UNIQUE which are already constraints)
	const idxResult = await pool.query<IndexRow>(`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname NOT IN (
        SELECT constraint_name FROM information_schema.table_constraints
        WHERE table_schema = 'public' AND constraint_type IN ('PRIMARY KEY', 'UNIQUE')
      )
    ORDER BY tablename, indexname
  `);

	// 6. Fetch real CHECK constraints with their definitions
	const checkResult = await pool.query<{
		conname: string;
		tbl: string;
		def: string;
	}>(`
    SELECT conname, conrelid::regclass::text AS tbl,
           pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
      AND contype = 'c'
      AND conname NOT LIKE '%\\_not\\_null' ESCAPE '\\'
    ORDER BY tbl, conname
  `);

	// 7. Fetch triggers
	const triggersResult = await pool.query<{
		tgname: string;
		relname: string;
		tgdef: string;
	}>(`
    SELECT tgname, c.relname, 
           pg_get_triggerdef(t.oid) AS tgdef
    FROM pg_trigger t
    JOIN pg_class c ON t.tgrelid = c.oid
    WHERE c.relnamespace = 'public'::regnamespace
      AND NOT t.tgisinternal
    ORDER BY c.relname, tgname
  `);

	// Build lookup maps
	const columnsByTable = new Map<string, ColumnRow[]>();
	for (const row of colsResult.rows) {
		const list = columnsByTable.get(row.table_name) ?? [];
		list.push(row);
		columnsByTable.set(row.table_name, list);
	}

	const constraintsByTable = new Map<string, ConstraintRow[]>();
	for (const row of consResult.rows) {
		const list = constraintsByTable.get(row.table_name) ?? [];
		list.push(row);
		constraintsByTable.set(row.table_name, list);
	}

	const keyColsByConstraint = new Map<string, string[]>();
	for (const row of keyColsResult.rows) {
		const list = keyColsByConstraint.get(row.constraint_name) ?? [];
		list.push(row.column_name);
		keyColsByConstraint.set(row.constraint_name, list);
	}

	const refByConstraint = new Map<string, RefConstraintRow>();
	for (const row of refResult.rows) {
		refByConstraint.set(row.constraint_name, row);
	}

	const indexesByTable = new Map<string, IndexRow[]>();
	for (const row of idxResult.rows) {
		const list = indexesByTable.get(row.tablename) ?? [];
		list.push(row);
		indexesByTable.set(row.tablename, list);
	}

	const checkDefsByTable = new Map<string, typeof checkResult.rows>();
	for (const row of checkResult.rows) {
		const list = checkDefsByTable.get(row.tbl) ?? [];
		list.push(row);
		checkDefsByTable.set(row.tbl, list);
	}

	const triggersByTable = new Map<string, typeof triggersResult.rows>();
	for (const row of triggersResult.rows) {
		const list = triggersByTable.get(row.relname) ?? [];
		list.push(row);
		triggersByTable.set(row.relname, list);
	}

	const tableNames = Array.from(columnsByTable.keys()).sort();
	const lines: string[] = [];
	const now = new Date().toISOString().split("T")[0];

	// Header
	lines.push(
		"-- ============================================================================",
	);
	lines.push("-- Futbolytics Schema — generated from live database");
	lines.push(`-- Generated: ${now}`);
	lines.push("-- Tables: " + tableNames.length);
	lines.push(
		"-- ============================================================================",
	);
	lines.push("");

	// Extensions
	lines.push(
		"-- ============================================================================",
	);
	lines.push("-- Extensions");
	lines.push(
		"-- ============================================================================",
	);
	lines.push("");
	lines.push('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";');
	lines.push("");

	// Tables
	for (const table of tableNames) {
		const cols = columnsByTable.get(table)!;
		const constraints = constraintsByTable.get(table) ?? [];

		lines.push(
			"-- ============================================================================",
		);
		lines.push(`-- ${table}`);
		lines.push(
			"-- ============================================================================",
		);
		lines.push("");

		// Column definitions
		const colDefs: string[] = [];
		for (const col of cols) {
			let def = `  ${col.column_name} ${buildType(col)}`;
			if (col.is_nullable === "NO") def += " NOT NULL";
			const cleaned = cleanDefault(col.column_default);
			if (cleaned) def += ` DEFAULT ${cleaned}`;
			colDefs.push(def);
		}

		// Inline constraints (PK, UNIQUE, CHECK, FK)
		const pk = constraints.find((c) => c.constraint_type === "PRIMARY KEY");
		const uniqueCons = constraints.filter(
			(c) => c.constraint_type === "UNIQUE",
		);
		const fkCons = constraints.filter(
			(c) => c.constraint_type === "FOREIGN KEY",
		);

		const constraintLines: string[] = [];

		if (pk) {
			const pkCols = keyColsByConstraint.get(pk.constraint_name) ?? [];
			constraintLines.push(
				`  CONSTRAINT ${pk.constraint_name} PRIMARY KEY (${pkCols.join(", ")})`,
			);
		}

		for (const uc of uniqueCons) {
			const cols_ = keyColsByConstraint.get(uc.constraint_name) ?? [];
			constraintLines.push(
				`  CONSTRAINT ${uc.constraint_name} UNIQUE (${cols_.join(", ")})`,
			);
		}

		for (const fk of fkCons) {
			const fkCols = keyColsByConstraint.get(fk.constraint_name) ?? [];
			const ref = refByConstraint.get(fk.constraint_name);
			if (ref) {
				constraintLines.push(
					`  CONSTRAINT ${fk.constraint_name} FOREIGN KEY (${fkCols.join(", ")})` +
						` REFERENCES ${ref.foreign_table_name}(${ref.foreign_column_name})` +
						(ref.delete_rule !== "NO ACTION"
							? ` ON DELETE ${ref.delete_rule}`
							: "") +
						(ref.update_rule !== "NO ACTION"
							? ` ON UPDATE ${ref.update_rule}`
							: ""),
				);
			}
		}

		// Real CHECK constraints (skip auto-generated NOT NULL checks)
		const realChecks = checkDefsByTable.get(table) ?? [];
		for (const chk of realChecks) {
			constraintLines.push(`  CONSTRAINT ${chk.conname} ${chk.def}`);
		}

		const allDefs = [...colDefs, ...constraintLines];

		lines.push(`CREATE TABLE ${table} (`);
		lines.push(allDefs.join(",\n"));
		lines.push(");");
		lines.push("");

		// Indexes
		const indexes = indexesByTable.get(table);
		if (indexes && indexes.length > 0) {
			for (const idx of indexes) {
				lines.push(idx.indexdef + ";");
			}
			lines.push("");
		}

		// Triggers
		const triggers = triggersByTable.get(table);
		if (triggers && triggers.length > 0) {
			for (const trg of triggers) {
				lines.push(trg.tgdef + ";");
			}
			lines.push("");
		}
	}

	const output = lines.join("\n") + "\n";
	console.log(output);
	await pool.end();
}

main().catch((e) => {
	console.error(e);
	pool.end();
	process.exit(1);
});
