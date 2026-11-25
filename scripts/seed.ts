import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });

async function main() {
	const url = process.env.DATABASE_URL_UNPOOLED;
	if (!url) throw new Error("DATABASE_URL_UNPOOLED required");

	const dir = path.resolve(process.cwd(), "db/seeds");
	const files = readdirSync(dir)
		.filter((f) => f.endsWith(".sql"))
		.sort();

	const client = new Client({ connectionString: url });
	await client.connect();
	try {
		for (const file of files) {
			await client.query("BEGIN");
			try {
				await client.query(readFileSync(path.join(dir, file), "utf8"));
				await client.query("COMMIT");
				console.log(`seed ok: ${file}`);
			} catch (e) {
				await client.query("ROLLBACK");
				throw new Error(`seed ${file} failed: ${(e as Error).message}`);
			}
		}
	} finally {
		await client.end();
	}
}

main().catch((e) => {
	console.error(e.message);
	process.exit(1);
});
