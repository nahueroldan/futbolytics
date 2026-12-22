import { describe, expect, it } from "vitest";
import { FALLBACK_TEAM_COLORS, getTeamColors, KIT_PATTERNS } from "@/lib/teams";
import colors from "@/lib/teams/colors.json";
import {
	accentOnPlate,
	barPaint,
	PLATE_COLOR,
	patternPaint,
	VERTICAL_STRIPES,
} from "@/lib/ui/pattern-paint";

const RED = "#e3221c";
const WHITE = "#ffffff";
const BLUE = "#07458c";
const YELLOW = "#f9b919";

/** Los gradientes con corte duro repiten la posicion: `color A% B%`. Nada de paradas sueltas. */
function stops(css: string): string[] {
	const inner = css.slice(css.indexOf(",") + 1, css.lastIndexOf(")"));
	return inner.split(/,\s*(?=#)/).map((s) => s.trim());
}

describe("patternPaint", () => {
	it("solid: un solo color", () => {
		expect(patternPaint([RED, WHITE], "solid")).toBe(
			`linear-gradient(${RED}, ${RED})`,
		);
	});

	it("vertical: rayas alternadas con cortes duros (cada raya con inicio y fin)", () => {
		const css = patternPaint([RED, WHITE], "vertical");
		expect(css.startsWith("linear-gradient(90deg,")).toBe(true);
		const s = stops(css);
		expect(s).toHaveLength(VERTICAL_STRIPES);
		s.forEach((stop, i) => {
			expect(stop.startsWith(i % 2 === 0 ? RED : WHITE)).toBe(true);
			expect(stop).toMatch(/^#[0-9a-f]{6} [\d.]+% [\d.]+%$/);
		});
		expect(s[0]).toContain(" 0% ");
		expect(s.at(-1)).toMatch(/ 100%$/);
	});

	it("horizontal: franja central del secundario entre dos del principal (Boca)", () => {
		expect(patternPaint([BLUE, YELLOW], "horizontal")).toBe(
			`linear-gradient(180deg, ${BLUE} 0 30%, ${YELLOW} 30% 70%, ${BLUE} 70% 100%)`,
		);
	});

	it('sash: banda diagonal "/" del secundario sobre el fondo del principal (River: banda roja sobre blanco)', () => {
		expect(patternPaint([WHITE, RED], "sash")).toBe(
			`linear-gradient(to bottom right, ${WHITE} 0 34%, ${RED} 34% 66%, ${WHITE} 66% 100%)`,
		);
	});

	it('sash: la diagonal sube hacia la derecha ("to bottom right", no "to top right") y el fondo ocupa los extremos', () => {
		const css = patternPaint([WHITE, RED], "sash");
		expect(css).toMatch(/^linear-gradient\(to bottom right, /);
		expect(css).not.toContain("to top right");
		// Extremos del principal (fondo), centro del secundario (banda).
		expect(css.indexOf(WHITE)).toBeLessThan(css.indexOf(RED));
		expect(css.lastIndexOf(WHITE)).toBeGreaterThan(css.indexOf(RED));
	});

	it("halves: mitades verticales", () => {
		expect(patternPaint([RED, "#000000"], "halves")).toBe(
			`linear-gradient(90deg, ${RED} 0 50%, #000000 50% 100%)`,
		);
	});

	it("nunca hay degradado suave: toda parada repite su posicion (inicio y fin)", () => {
		for (const p of KIT_PATTERNS) {
			const css = patternPaint([RED, WHITE], p);
			for (const stop of stops(
				css.replace(/^linear-gradient\(([^#]*),/, "x,"),
			)) {
				if (p === "solid") continue;
				expect(stop, `${p}: ${stop}`).toMatch(
					/^#[0-9a-f]{6} [\d.]+%? [\d.]+%$/,
				);
			}
		}
	});

	it("un solo color: el secundario repite el principal", () => {
		expect(patternPaint([RED], "halves")).toBe(
			`linear-gradient(90deg, ${RED} 0 50%, ${RED} 50% 100%)`,
		);
	});

	it("sin colores o patron desconocido: neutro liso", () => {
		expect(patternPaint(null, "vertical")).toMatch(
			/^linear-gradient\(90deg, #3a4640 /,
		);
		expect(patternPaint([RED], null)).toBe(`linear-gradient(${RED}, ${RED})`);
		expect(patternPaint([RED], undefined)).toBe(
			`linear-gradient(${RED}, ${RED})`,
		);
	});
});

describe("accentOnPlate", () => {
	it("usa el primer color con luminancia suficiente", () => {
		expect(accentOnPlate([RED, WHITE])).toBe(RED);
		expect(accentOnPlate(["#000000", WHITE])).toBe(WHITE);
	});
	it("si todos son oscuros, blanco", () => {
		expect(accentOnPlate(["#000000", "#051e46"])).toBe("#ffffff");
	});
	it("sin colores: el neutro es claro y no se pierde sobre la placa", () => {
		expect(accentOnPlate(null)).toMatch(/^#/);
	});
});

describe("patron por club (colors.json)", () => {
	const entries = Object.entries(colors) as [string, { pattern?: string }][];

	it("los 130 clubes tienen un patron valido", () => {
		expect(entries).toHaveLength(130);
		for (const [slug, c] of entries) {
			expect(KIT_PATTERNS as readonly string[], slug).toContain(c.pattern);
		}
	});

	it("casos conocidos", () => {
		expect(getTeamColors("river-plate").pattern).toBe("sash");
		expect(getTeamColors("boca-juniors").pattern).toBe("horizontal");
		expect(getTeamColors("racing-club").pattern).toBe("vertical");
		expect(getTeamColors("independiente").pattern).toBe("solid");
		expect(getTeamColors("newells-old-boys").pattern).toBe("halves");
	});

	it("slug desconocido: liso", () => {
		expect(getTeamColors("no-existe")).toEqual(FALLBACK_TEAM_COLORS);
		expect(FALLBACK_TEAM_COLORS.pattern).toBe("solid");
	});
});

it("la placa es oscura", () => {
	expect(PLATE_COLOR).toBe("#1a1a1a");
});

describe("barPaint", () => {
	it("dos colores: principal arriba y secundario abajo con corte duro", () => {
		expect(barPaint([RED, WHITE])).toBe(
			`linear-gradient(180deg, ${RED} 0 50%, ${WHITE} 50% 100%)`,
		);
	});

	it("un solo color o colores repetidos: barra lisa", () => {
		expect(barPaint([RED])).toBe(`linear-gradient(${RED}, ${RED})`);
		expect(barPaint([RED, RED])).toBe(`linear-gradient(${RED}, ${RED})`);
	});

	it("sin colores validos: usa el neutro", () => {
		expect(barPaint(null)).toMatch(/^linear-gradient\(#/);
	});
});
