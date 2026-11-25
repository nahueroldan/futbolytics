import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import colors from "@/lib/teams/colors.json";
import { isAllowedByRobots } from "../../../scripts/crests/build-crests";

const root = path.resolve(__dirname, "../../..");
const mappings = JSON.parse(
	readFileSync(path.join(root, "db/seeds/team_mappings.json"), "utf8"),
) as { teams: { slug: string }[] };
const sources = JSON.parse(
	readFileSync(path.join(root, "db/seeds/crest_sources.json"), "utf8"),
) as { crests: Record<string, { url: string; source: string }> };

describe("escudos versionados", () => {
	it("hay fuente, archivo y colores para los 30 equipos", () => {
		for (const { slug } of mappings.teams) {
			expect(sources.crests[slug], slug).toBeDefined();
			expect(
				existsSync(path.join(root, `public/crests/${slug}.webp`)),
				slug,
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
