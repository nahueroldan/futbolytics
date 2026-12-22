import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCompetitionByKey } from "@/lib/competitions";
import { PROFILES } from "../../../scripts/pipeline/profiles";

const CLAVES = [
	"ar/primera-nacional",
	"ar/primera-b",
	"ar/copa-argentina",
	"ar/supercopa-argentina",
	"ar/trofeo-de-campeones",
];
const SQL = readFileSync(
	"db/migrations/20261221120000_competencias_argentinas_datos_referencia.sql",
	"utf8",
);
const leer = (f: string) =>
	JSON.parse(readFileSync(f, "utf8")) as {
		teams: { slug: string; espnId: string }[];
		historical?: { slug: string; espnId: string }[];
	};

describe("competencias argentinas (datos, sin publicar)", () => {
	const perfiles = CLAVES.map((k) => PROFILES.find((p) => p.key === k));

	// Publicadas: las 3 copas (perfil habilitado y entrada live en el catalogo); las
	// divisiones siguen solo con datos (perfil deshabilitado, fuera del catalogo).
	const PUBLICADAS = [
		"ar/copa-argentina",
		"ar/supercopa-argentina",
		"ar/trofeo-de-campeones",
	];

	it("existen los 5 perfiles; las 3 copas estan publicadas y las divisiones no", () => {
		for (const [i, p] of perfiles.entries()) {
			expect(p, CLAVES[i]).toBeDefined();
			const publicada = PUBLICADAS.includes(CLAVES[i]);
			expect(p?.enabled, CLAVES[i]).toBe(publicada);
			expect(getCompetitionByKey(CLAVES[i])?.status ?? null).toBe(
				publicada ? "live" : null,
			);
		}
		expect(new Set(PROFILES.map((p) => p.key)).size).toBe(PROFILES.length);
	});

	it("cada fase de seasonSlugs existe en la migracion", () => {
		for (const p of perfiles) {
			if (!p) continue;
			for (const m of Object.values(p.espn.seasonSlugs))
				expect(SQL, `${p.key}: fase ${m.phase}`).toContain(`'${m.phase}'`);
			expect(SQL).toContain(`'${p.leagueSlug}'`);
		}
	});

	it("los equipos nuevos tienen espnId y slug unicos y no repiten otros archivos", () => {
		const nuevos = leer("db/seeds/team_mappings_argentina.json").teams;
		const otros = [
			"db/seeds/team_mappings.json",
			"db/seeds/team_mappings_conmebol.json",
		].flatMap((f) => {
			const d = leer(f);
			return [...d.teams, ...(d.historical ?? [])];
		});
		expect(new Set(nuevos.map((t) => t.espnId)).size).toBe(nuevos.length);
		expect(new Set(nuevos.map((t) => t.slug)).size).toBe(nuevos.length);
		const ids = new Set(otros.map((t) => t.espnId));
		const slugs = new Set(otros.map((t) => t.slug));
		for (const t of nuevos) {
			expect(ids.has(t.espnId), `espnId ${t.espnId} repetido`).toBe(false);
			expect(slugs.has(t.slug), `slug ${t.slug} repetido`).toBe(false);
		}
	});
});
