import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	contrastRatio,
	evaluate,
	parseHex,
	readThemes,
	type Tokens,
} from "@/lib/contrast";
import { getTeamColors, teamColorSlugs } from "@/lib/teams";
import {
	activeTeamTheme,
	deriveTeamTheme,
	hslToHex,
	parseTeamColorsEnabled,
	TEAM_THEME_INIT_SCRIPT,
	TEAM_THEME_KEY,
	TEAM_THEME_TOKENS,
	type ThemeMode,
	teamThemesCss,
	writeTeamColorsEnabled,
} from "@/lib/ui/team-theme";

const themes = readThemes(readFileSync("app/globals.css", "utf8"));
const MODES: ThemeMode[] = ["light", "dark"];

/** Colores extremos que no estan (o no son tan extremos) en colors.json. */
const EXTREMOS: Record<string, string[]> = {
	"blanco-puro": ["#ffffff"],
	"negro-puro": ["#000000", "#ffffff"],
	"amarillo-pastel": ["#ffff66", "#ffffff"],
	"celeste-claro": ["#cfeaff", "#ffffff"],
	"azul-marino": ["#000080", "#f9b919"],
	"rojo-puro": ["#ff0000", "#ffffff"],
	"gris-medio": ["#808080"],
	"verde-neon": ["#39ff14", "#000000"],
	"sin-colores": [],
};

const equipos: Record<string, { colors: string[] }> = {
	...Object.fromEntries(
		teamColorSlugs().map((s) => [s, { colors: getTeamColors(s).colors }]),
	),
	...Object.fromEntries(
		Object.entries(EXTREMOS).map(([k, c]) => [k, { colors: c }]),
	),
};

function tokensOf(slug: string, mode: ThemeMode): Tokens {
	const base = mode === "light" ? themes.light : themes.dark;
	return { ...base, ...deriveTeamTheme(equipos[slug], mode) };
}

const ratio = (a: string, b: string) => contrastRatio(parseHex(a), parseHex(b));

describe("hslToHex", () => {
	it("convierte primarios y grises", () => {
		expect(hslToHex(0, 1, 0.5)).toBe("#ff0000");
		expect(hslToHex(120, 1, 0.5)).toBe("#00ff00");
		expect(hslToHex(240, 1, 0.5)).toBe("#0000ff");
		expect(hslToHex(0, 0, 0)).toBe("#000000");
		expect(hslToHex(0, 0, 1)).toBe("#ffffff");
		expect(hslToHex(200, 0, 0.5)).toBe("#808080");
	});
});

describe("deriveTeamTheme", () => {
	it("devuelve todos los tokens como #rrggbb", () => {
		for (const mode of MODES) {
			const t = deriveTeamTheme({ colors: ["#07458c", "#f9b919"] }, mode);
			expect(Object.keys(t).sort()).toEqual([...TEAM_THEME_TOKENS].sort());
			for (const v of Object.values(t)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
		}
	});

	it("tinta el fondo con el matiz del equipo, muy claro (claro) o muy oscuro (oscuro)", () => {
		const boca = { colors: ["#07458c", "#f9b919"] };
		const l = deriveTeamTheme(boca, "light");
		const d = deriveTeamTheme(boca, "dark");
		const [r, , b] = parseHex(l.paper);
		expect(b).toBeGreaterThan(r); // azulado
		expect(ratio(l.paper, "#ffffff")).toBeLessThan(1.25);
		expect(ratio(d.paper, "#000000")).toBeLessThan(1.35);
	});

	it("no toca el color del equipo si ya cumple (azul oscuro en claro)", () => {
		expect(
			deriveTeamTheme({ colors: ["#07458c", "#f9b919"] }, "light").accent,
		).toBe("#07458c");
	});

	it("corrige un acento muy claro en modo claro y uno muy oscuro en modo oscuro", () => {
		const amarillo = { colors: ["#eec709", "#048a40"] };
		const light = deriveTeamTheme(amarillo, "light");
		expect(light.accent).not.toBe("#eec709");
		expect(ratio(light.accent, light.paper)).toBeGreaterThanOrEqual(4.5);
		const azul = { colors: ["#06103a", "#ffffff"] };
		const dark = deriveTeamTheme(azul, "dark");
		expect(dark.accent).not.toBe("#06103a");
		expect(ratio(dark.accent, dark.paper)).toBeGreaterThanOrEqual(4.5);
	});

	it("blanco y negro: tema neutro (grises, sin matiz)", () => {
		for (const mode of MODES) {
			const t = deriveTeamTheme({ colors: ["#000000", "#ffffff"] }, mode);
			for (const v of Object.values(t)) {
				const [r, g, b] = parseHex(v);
				expect(r).toBe(g);
				expect(g).toBe(b);
			}
		}
	});

	it("sin colores: no lanza y es neutro", () => {
		expect(() => deriveTeamTheme({ colors: [] }, "light")).not.toThrow();
	});
});

describe("contraste AA con el tema de cada equipo", () => {
	for (const mode of MODES) {
		it(`todos los pares de lib/contrast.ts cumplen AA en ${mode} (${Object.keys(equipos).length} equipos, incluidos extremos)`, () => {
			const malos = Object.keys(equipos).flatMap((slug) =>
				evaluate(mode, tokensOf(slug, mode))
					.filter((r) => !r.ok)
					.map((r) => `${slug} ${mode}: ${r.name} ${r.ratio.toFixed(2)}`),
			);
			expect(malos).toEqual([]);
		});

		it(`pares propios del tema en ${mode}: acento, bordes, barra de marca y dorado`, () => {
			const malos: string[] = [];
			const check = (slug: string, name: string, r: number, min: number) => {
				if (r < min) malos.push(`${slug} ${mode}: ${name} ${r.toFixed(2)}`);
			};
			for (const slug of Object.keys(equipos)) {
				const t = tokensOf(slug, mode);
				for (const bg of ["paper", "surface", "raised"]) {
					check(slug, `accent/${bg}`, ratio(t.accent, t[bg]), 4.5);
					check(slug, `ink/${bg}`, ratio(t.ink, t[bg]), 4.5);
					check(slug, `muted/${bg}`, ratio(t.muted, t[bg]), 4.5);
					check(slug, `line-strong/${bg}`, ratio(t["line-strong"], t[bg]), 3);
				}
				for (const p of ["pitch", "pitch-deep", "pitch-soft"]) {
					check(slug, `chalk/${p}`, ratio(t.chalk, t[p]), 4.5);
					check(slug, `gold/${p}`, ratio(t.gold, t[p]), 4.5);
					check(slug, `${p}/gold (texto del boton)`, ratio(t[p], t.gold), 4.5);
				}
				// Texto dorado sobre las placas oscuras de los banners y los ajustes.
				check(slug, "gold/placa #1a1a1a", ratio(t.gold, "#1a1a1a"), 4.5);
			}
			expect(malos).toEqual([]);
		});
	}
});

describe("teamThemesCss", () => {
	const css = teamThemesCss({
		"boca-juniors": { colors: ["#07458c", "#f9b919"] },
		riestra: { colors: ["#000000", "#ffffff"] },
	});
	it("declara claro y oscuro por equipo y tres reglas generales", () => {
		expect(css).toContain('html:root[data-team-theme="boca-juniors"]{');
		expect(css).toContain("--tl-accent:#07458c;");
		expect(css).toContain("--td-accent:");
		expect(css).toContain("@media (prefers-color-scheme:dark){");
		expect(css).toContain(':not([data-theme="light"])');
		expect(css).toContain('[data-theme="dark"]{');
		// Las reglas generales solo matchean slugs con tema: un slug desconocido no rompe tokens.
		expect(css).toContain(
			'html:root:is([data-team-theme="boca-juniors"],[data-team-theme="riestra"])',
		);
	});
	it("app/team-themes.css esta al dia (npm run themes:build)", () => {
		const all = Object.fromEntries(
			teamColorSlugs().map((s) => [s, getTeamColors(s)]),
		);
		expect(readFileSync("app/team-themes.css", "utf8")).toBe(
			teamThemesCss(all),
		);
	});
});

describe("preferencia", () => {
	it("encendida por defecto; solo '0' la apaga", () => {
		expect(parseTeamColorsEnabled(null)).toBe(true);
		expect(parseTeamColorsEnabled("1")).toBe(true);
		expect(parseTeamColorsEnabled("basura")).toBe(true);
		expect(parseTeamColorsEnabled("0")).toBe(false);
	});
	it("write: encendido borra la clave, apagado guarda 0", () => {
		const data = new Map<string, string>();
		const storage = {
			setItem: (k: string, v: string) => void data.set(k, v),
			removeItem: (k: string) => void data.delete(k),
		};
		writeTeamColorsEnabled(storage, false);
		expect(data.get(TEAM_THEME_KEY)).toBe("0");
		writeTeamColorsEnabled(storage, true);
		expect(data.has(TEAM_THEME_KEY)).toBe(false);
	});
	it("activeTeamTheme: favorito solo con el toggle encendido", () => {
		expect(activeTeamTheme("boca-juniors", true)).toBe("boca-juniors");
		expect(activeTeamTheme("boca-juniors", false)).toBeNull();
		expect(activeTeamTheme(null, true)).toBeNull();
	});
});

describe("TEAM_THEME_INIT_SCRIPT", () => {
	function run(store: Record<string, string> | "throw") {
		const attrs: Record<string, string> = {};
		const document = {
			documentElement: {
				setAttribute: (k: string, v: string) => {
					attrs[k] = v;
				},
			},
		};
		const localStorage = {
			getItem: (k: string) => {
				if (store === "throw") throw new Error("x");
				return store[k] ?? null;
			},
		};
		new Function("document", "localStorage", TEAM_THEME_INIT_SCRIPT)(
			document,
			localStorage,
		);
		return attrs;
	}
	const FAV = "futbolytics:favorite-team";
	it("con favorito aplica data-fav y data-team-theme", () => {
		expect(run({ [FAV]: "boca-juniors" })).toEqual({
			"data-fav": "1",
			"data-team-theme": "boca-juniors",
		});
	});
	it("con el toggle apagado deja solo data-fav", () => {
		expect(run({ [FAV]: "boca-juniors", [TEAM_THEME_KEY]: "0" })).toEqual({
			"data-fav": "1",
		});
	});
	it("sin favorito, slug invalido o storage bloqueado: no escribe ni lanza", () => {
		expect(run({})).toEqual({});
		expect(run({ [FAV]: "Boca Juniors!" })).toEqual({});
		expect(run({ [FAV]: '"><script>' })).toEqual({});
		expect(run("throw")).toEqual({});
	});
});
