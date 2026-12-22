import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const yml = readFileSync(path.resolve(".github/workflows/sync.yml"), "utf8");

/** Bloque `- name: <nombre>` del workflow, hasta el siguiente paso. */
function step(name: string): string {
	const start = yml.indexOf(`- name: ${name}`);
	expect(start, `paso "${name}"`).toBeGreaterThan(-1);
	const next = yml.indexOf("\n      - name:", start + 1);
	return yml.slice(start, next === -1 ? undefined : next);
}

describe("sync.yml: cron de la LPF intacto", () => {
	it("el cron sigue siendo results cada 2 h y full diario", () => {
		expect(yml).toContain('- cron: "20 */2 * * *"');
		expect(yml).toContain('- cron: "40 9 * * *"');
	});

	it("el paso Sync llama a `npm run sync` con el modo y sin competencia salvo dispatch", () => {
		const s = step("Sync");
		expect(s).toContain(
			'npm run sync -- --mode="$SYNC_MODE" ${SYNC_COMPETITION:+--competition="$SYNC_COMPETITION"} ${SYNC_BOOTSTRAP:+--espn-bootstrap}',
		);
		// No corre ni el seed ni el backfill de totales.
		expect(s).toContain("env.SYNC_MODE != 'backfill-totals'");
		expect(s).toContain("env.SYNC_MODE != 'seed-mappings'");
	});

	it("SYNC_COMPETITION solo se llena en workflow_dispatch (el cron la deja vacia)", () => {
		expect(yml).toMatch(
			/SYNC_COMPETITION: \$\{\{ github\.event_name == 'workflow_dispatch' && github\.event\.inputs\.competition \|\| '' \}\}/,
		);
	});

	it("el modo del cron sigue siendo results o full (nunca seed-mappings)", () => {
		expect(yml).toContain(
			"SYNC_MODE: ${{ github.event.schedule == '40 9 * * *' && 'full' || github.event.inputs.mode || 'results' }}",
		);
	});
});

describe("sync.yml: modo manual seed-mappings", () => {
	it("es una opcion de workflow_dispatch y el input competition tiene como default la LPF", () => {
		expect(yml).toMatch(/options: \[[^\]]*seed-mappings[^\]]*\]/);
		expect(yml).toMatch(
			/competition:[\s\S]*?options: \["ar\/liga-profesional", "conmebol\/libertadores", "ar\/primera-nacional", "ar\/primera-b", "ar\/copa-argentina", "ar\/supercopa-argentina", "ar\/trofeo-de-campeones"\]\s+default: "ar\/liga-profesional"/,
		);
	});

	it("corre db:seed:mappings con --competition contra la base main, solo en ese modo", () => {
		const s = step("Cargar equipos y mappings");
		expect(s).toContain("if: env.SYNC_MODE == 'seed-mappings'");
		expect(s).toContain(
			'npm run db:seed:mappings -- --competition="$SYNC_COMPETITION"',
		);
		expect(s).toContain(
			"DATABASE_URL_UNPOOLED: ${{ secrets.DATABASE_URL_MAIN_UNPOOLED }}",
		);
	});
});

describe("sync.yml: modo manual revalidate", () => {
	it("es una opcion de workflow_dispatch y el paso Sync no corre en ese modo", () => {
		expect(yml).toMatch(/options: \[[^\]]*revalidate[^\]]*\]/);
		expect(step("Sync")).toContain("env.SYNC_MODE != 'revalidate'");
	});

	it("invalida el sitio con el secreto del repo, solo en ese modo y sin tocar la base", () => {
		const s = step("Invalidar el cache del sitio");
		expect(s).toContain("if: env.SYNC_MODE == 'revalidate'");
		expect(s).toContain("/api/revalidate");
		expect(s).toContain("REVALIDATE_SECRET: ${{ secrets.REVALIDATE_SECRET }}");
		expect(s).not.toContain("DATABASE_URL");
	});

	it("el cron sigue sin poder disparar revalidate (el modo del cron es results o full)", () => {
		expect(yml).toContain(
			"SYNC_MODE: ${{ github.event.schedule == '40 9 * * *' && 'full' || github.event.inputs.mode || 'results' }}",
		);
	});

	it("el job tiene 20 minutos: recorre LPF, Libertadores, 2 divisiones y 3 copas argentinas", () => {
		expect(yml).toContain("timeout-minutes: 20");
	});
});
