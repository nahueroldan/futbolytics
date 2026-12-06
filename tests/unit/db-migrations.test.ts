import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const files = readdirSync(path.resolve("db/migrations")).filter((f) =>
	f.endsWith(".sql"),
);

describe("db/migrations", () => {
	it("cada migracion tiene un prefijo de version de 14 digitos", () => {
		for (const f of files) expect(f, f).toMatch(/^\d{14}_.+\.sql$/);
	});

	it("ninguna version (prefijo) se repite: dbmate la usa como clave unica", () => {
		const versions = files.map((f) => f.slice(0, 14));
		const dup = versions.filter((v, i) => versions.indexOf(v) !== i);
		expect(dup).toEqual([]);
	});
});
