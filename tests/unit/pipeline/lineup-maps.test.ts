import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	deriveMinutes,
	extractPlayMinutes,
	isCoherentFormation,
	matchEndMinute,
	POSITION_CODE_GROUPS,
	parseClockMinute,
	parseFormation,
	positionGroupFromCode,
} from "../../../scripts/pipeline/sources/lineup-maps";

describe("parseClockMinute", () => {
	it.each([
		["85'", 85],
		["0'", 0],
		["45'+2'", 47],
		["90'+3'", 93],
		["90+3'", 93],
		["120'+1'", 121],
		[" 7 ' ", 7],
	])("%s -> %s", (input, expected) => {
		expect(parseClockMinute(input)).toBe(expected);
	});
	it.each([
		[""],
		[null],
		[undefined],
		["HT"],
		["abc"],
		["90'+"],
	])("%s -> null", (input) => {
		expect(parseClockMinute(input)).toBeNull();
	});
});

describe("formacion", () => {
	it("acepta el formato de la base y rechaza el resto", () => {
		expect(parseFormation(" 4-2-3-1 ")).toBe("4-2-3-1");
		expect(parseFormation("4-4-2")).toBe("4-4-2");
		for (const bad of ["442", "4-4-", "4--4", "4-4-2-1-1-1-1", "a-b", "", null])
			expect(parseFormation(bad as string | null)).toBeNull();
	});
	it("coherente solo si suma 10 de campo", () => {
		for (const ok of ["4-2-3-1", "3-5-2", "4-3-3", "5-3-2", "3-4-2-1"])
			expect(isCoherentFormation(ok)).toBe(true);
		for (const bad of ["4-4-3", "4-3", "3-5-1", "4-4", "xx"])
			expect(isCoherentFormation(bad)).toBe(false);
		expect(isCoherentFormation(null)).toBe(false);
	});
});

describe("posicion fina -> grupo", () => {
	it("mapea los codigos de ESPN y SUB no tiene grupo", () => {
		expect(positionGroupFromCode("G")).toBe("GK");
		expect(positionGroupFromCode("cd-l")).toBe("DEF");
		expect(positionGroupFromCode("CM-R")).toBe("MID");
		expect(positionGroupFromCode("RCF")).toBe("FWD");
		expect(positionGroupFromCode("SUB")).toBeNull();
		expect(positionGroupFromCode(null)).toBeNull();
		expect(positionGroupFromCode("ZZ")).toBeNull();
	});
	it("un codigo de una letra desconocido cae al mapa del plantel", () => {
		expect(positionGroupFromCode("D")).toBe("DEF");
	});
	it("coincide con la tabla position_codes de las migraciones", () => {
		const dir = path.resolve("db/migrations");
		const fromSql = new Map<string, string | null>();
		for (const f of readdirSync(dir).sort()) {
			const sql = readFileSync(path.join(dir, f), "utf8");
			const block = /INSERT INTO public\.position_codes[^;]*;/g;
			for (const m of sql.match(block) ?? [])
				for (const row of m.matchAll(/\('([A-Z-]+)',\s*(NULL|'[A-Z]+')/g))
					fromSql.set(row[1], row[2] === "NULL" ? null : row[2].slice(1, -1));
		}
		expect(fromSql.size).toBeGreaterThan(18);
		for (const [code, group] of fromSql)
			expect(group === null ? null : POSITION_CODE_GROUPS[code]).toBe(group);
		for (const code of Object.keys(POSITION_CODE_GROUPS))
			expect(fromSql.has(code)).toBe(true);
	});
});

describe("fin del partido", () => {
	it("90 salvo alargue (AET) o penales tras alargue (PEN)", () => {
		expect(matchEndMinute("STATUS_FULL_TIME")).toBe(90);
		expect(matchEndMinute(null)).toBe(90);
		expect(matchEndMinute("STATUS_FINAL_AET")).toBe(120);
		expect(matchEndMinute("STATUS_FINAL_PEN")).toBe(120);
	});
});

describe("extractPlayMinutes", () => {
	it("ordena los cambios y toma la primera roja", () => {
		const r = extractPlayMinutes([
			{ minute: 80, substitution: true, redCard: false },
			{ minute: 60, substitution: true, redCard: false },
			{ minute: 70, substitution: false, redCard: true },
			{ minute: null, substitution: true, redCard: false },
		]);
		expect(r).toEqual({ substitutions: [60, 80], redCard: 70 });
	});
});

const base = {
	isStarter: true,
	subbedIn: false,
	subbedOut: false,
	inMinute: null,
	outMinute: null,
	redMinute: null,
};

describe("deriveMinutes", () => {
	it("titular que juega todo el partido: 90", () => {
		expect(deriveMinutes(base, 90)).toEqual({
			minutes: 90,
			subbedInMinute: null,
			subbedOutMinute: null,
		});
	});
	it("titular que juega todo un partido con alargue: 120", () => {
		expect(deriveMinutes(base, 120).minutes).toBe(120);
	});
	it("titular reemplazado: el minuto de salida", () => {
		expect(
			deriveMinutes({ ...base, subbedOut: true, outMinute: 85 }, 90),
		).toEqual({
			minutes: 85,
			subbedInMinute: null,
			subbedOutMinute: 85,
		});
	});
	it("tiempo agregado: sale en '90+3' (93) y juega 90", () => {
		const r = deriveMinutes({ ...base, subbedOut: true, outMinute: 93 }, 90);
		expect(r.minutes).toBe(90);
		expect(r.subbedOutMinute).toBe(93);
	});
	it("suplente que entra: fin menos minuto de entrada", () => {
		const sub = { ...base, isStarter: false, subbedIn: true, inMinute: 71 };
		expect(deriveMinutes(sub, 90)).toEqual({
			minutes: 19,
			subbedInMinute: 71,
			subbedOutMinute: null,
		});
	});
	it("suplente que entra en el alargue: 120 menos la entrada", () => {
		const sub = { ...base, isStarter: false, subbedIn: true, inMinute: 105 };
		expect(deriveMinutes(sub, 120).minutes).toBe(15);
	});
	it("suplente que entra y sale: salida menos entrada", () => {
		const sub = {
			...base,
			isStarter: false,
			subbedIn: true,
			subbedOut: true,
			inMinute: 60,
			outMinute: 75,
		};
		expect(deriveMinutes(sub, 90).minutes).toBe(15);
	});
	it("suplente que entra en tiempo agregado juega al menos 1 minuto", () => {
		const sub = { ...base, isStarter: false, subbedIn: true, inMinute: 92 };
		expect(deriveMinutes(sub, 90)).toMatchObject({
			minutes: 1,
			subbedInMinute: 92,
		});
	});
	it("suplente que no entra: 0 minutos", () => {
		expect(deriveMinutes({ ...base, isStarter: false }, 90)).toEqual({
			minutes: 0,
			subbedInMinute: null,
			subbedOutMinute: null,
		});
	});
	it("expulsado: juega hasta la roja", () => {
		expect(deriveMinutes({ ...base, redMinute: 75 }, 90).minutes).toBe(75);
	});
	it("sin el minuto del cambio no se inventan los minutos", () => {
		expect(
			deriveMinutes({ ...base, subbedOut: true, outMinute: null }, 90).minutes,
		).toBeNull();
		expect(
			deriveMinutes(
				{ ...base, isStarter: false, subbedIn: true, inMinute: null },
				90,
			).minutes,
		).toBeNull();
	});
});
