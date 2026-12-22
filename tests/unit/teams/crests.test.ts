import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import colors from "@/lib/teams/colors.json";
import {
	HD_SIZE,
	isAllowedByRobots,
	SMALL_SIZE,
} from "../../../scripts/crests/build-crests";

const root = path.resolve(__dirname, "../../..");
// Equipos con escudo: la LPF (team_mappings.json), los clubes no argentinos de la
// Libertadores (team_mappings_conmebol.json) y los de Primera Nacional, Primera B y
// Copa Argentina (team_mappings_argentina.json) salvo los que ESPN no tiene (SIN_ESCUDO).
const SIN_ESCUDO = [
	"argentino-monte-maiz",
	"deportivo-rincon",
	"gimnasia-chivilcoy",
	"san-martin-de-formosa",
	"sarmiento-de-la-banda",
	"sportivo-atenas",
];
const mappings = {
	teams: [
		"db/seeds/team_mappings.json",
		"db/seeds/team_mappings_conmebol.json",
		"db/seeds/team_mappings_argentina.json",
	]
		.flatMap(
			(f) =>
				(
					JSON.parse(readFileSync(path.join(root, f), "utf8")) as {
						teams: { slug: string }[];
					}
				).teams,
		)
		.filter((t) => !SIN_ESCUDO.includes(t.slug)),
};
const sources = JSON.parse(
	readFileSync(path.join(root, "db/seeds/crest_sources.json"), "utf8"),
) as {
	crests: Record<
		string,
		{ url: string; source: string; date?: string; note?: string }
	>;
};

describe("escudos versionados", () => {
	it("hay fuente, archivos (chico y HD) y colores para los 120 equipos (30 LPF + 40 Libertadores + 60 de las competencias argentinas)", () => {
		for (const { slug } of mappings.teams) {
			expect(sources.crests[slug], slug).toBeDefined();
			expect(
				existsSync(path.join(root, `public/crests/${slug}.webp`)),
				slug,
			).toBe(true);
			expect(
				existsSync(path.join(root, `public/crests/hd/${slug}.webp`)),
				`hd/${slug}`,
			).toBe(true);
			expect((colors as Record<string, unknown>)[slug], slug).toBeDefined();
		}
		expect(Object.keys(sources.crests)).toHaveLength(mappings.teams.length);
	});

	it("no hay dos equipos con la misma URL de escudo", () => {
		const urls = Object.values(sources.crests).map((c) => c.url);
		expect(new Set(urls).size).toBe(urls.length);
	});
});

describe("fuentes de escudos", () => {
	it("la primaria es el PNG de 500 px de ESPN por espnId; el respaldo se documenta", () => {
		for (const { slug, espnId } of mappings.teams as {
			slug: string;
			espnId: string;
		}[]) {
			const c = sources.crests[slug];
			expect(c.date, slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			if (c.source === "espn") {
				expect(c.url, slug).toBe(
					`https://a.espncdn.com/i/teamlogos/soccer/500/${espnId}.png`,
				);
			} else {
				expect(c.note, `${slug} usa respaldo sin nota`).toBeTruthy();
			}
		}
	});
});

describe("tamanos de los escudos", () => {
	it("el chico mide <= 128 px y el HD <= 400 px (< 60 KB), con transparencia", async () => {
		for (const { slug } of mappings.teams) {
			for (const [dir, size, maxBytes] of [
				["public/crests", SMALL_SIZE, 30 * 1024],
				["public/crests/hd", HD_SIZE, 60 * 1024],
			] as const) {
				const file = path.join(root, dir, `${slug}.webp`);
				const m = await sharp(file).metadata();
				expect(m.hasAlpha, file).toBe(true);
				expect(Math.max(m.width ?? 0, m.height ?? 0), file).toBeLessThanOrEqual(
					size,
				);
				// Un lado llena el lienzo (contenido recortado + margen fijo).
				expect(Math.max(m.width ?? 0, m.height ?? 0), file).toBeGreaterThan(
					size * 0.9,
				);
				expect(statSync(file).size, file).toBeLessThan(maxBytes);
			}
		}
	});
});

describe("isAllowedByRobots", () => {
	const robots =
		"User-agent: *\nDisallow: /cache/\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n";
	it("respeta Disallow y Allow mas especifico", () => {
		expect(isAllowedByRobots(robots, "/wp-content/uploads/a.png")).toBe(true);
		expect(isAllowedByRobots(robots, "/cache/x")).toBe(false);
		expect(isAllowedByRobots(robots, "/wp-admin/admin-ajax.php")).toBe(true);
		expect(isAllowedByRobots(robots, "/wp-admin/x")).toBe(false);
		expect(isAllowedByRobots("", "/cualquiera")).toBe(true);
	});
});
