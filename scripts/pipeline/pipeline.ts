import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

import { syncPromiedosHC } from "./adapters/promiedos-hc";
import { getPool } from "./lib/db";

async function main() {
	console.log("=== Promiedos Sync Pipeline ===\n");
	const pool = getPool();
	const client = await pool.connect();

	try {
		const leagues = [
			{ name: "Liga Profesional", fn: syncPromiedosHC },
			// Add more adapters here: gea, bac, etc.
		];

		for (const league of leagues) {
			console.log(`\n── ${league.name} ──`);
			try {
				await league.fn(client);
			} catch (error: unknown) {
				console.error(`Failed: ${(error as Error).message}`);
			}
		}

		console.log("\n=== Pipeline complete ===");
	} finally {
		client.release();
		await pool.end();
	}
}

main().catch(console.error);
