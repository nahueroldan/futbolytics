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
	onColor,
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
	// `flat`: el tema plano del equipo (el texto chalk de la barra va sin atenuar, ver lib/contrast.ts).
	return { ...base, ...deriveTeamTheme(equipos[slug], mode), flat: "1" };
}

const ratio = (a: string, b: string) => contrastRatio(parseHex(a), parseHex(b));
const BOCA = { colors: ["#07458c", "#f9b919"] };
const ALDOSIVI = { colors: ["#eec709", "#048a40"] };

describe("onColor", () => {
	it("elige blanco o negro por luminancia, siempre con AA", () => {
		expect(onColor("#07458c")).toBe("#ffffff");
		expect(onColor("#eec709")).toBe("#000000");
		for (const c of [
			"#e40c19",
			"#01a162",
			"#808080",
			"#777777",
			"#767676",
			"#ff0000",
			"#39ff14",
		])
			expect(ratio(onColor(c), c)).toBeGreaterThanOrEqual(4.5);
	});
});

describe("deriveTeamTheme (tema plano)", () => {
	it("devuelve todos los tokens como #rrggbb", () => {
		for (const mode of MODES) {
			const t = deriveTeamTheme(BOCA, mode);
			expect(Object.keys(t).sort()).toEqual([...TEAM_THEME_TOKENS].sort());
			for (const v of Object.values(t)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
		}
	});

	it("la barra, el pie y la barra inferior son el color primario tal cual, sin derivados", () => {
		for (const mode of MODES)
			for (const team of [BOCA, ALDOSIVI]) {
				const t = deriveTeamTheme(team, mode);
				expect(t.pitch).toBe(team.colors[0]);
				expect(t["pitch-deep"]).toBe(team.colors[0]);
				expect(t["pitch-soft"]).toBe(team.colors[0]);
			}
	});

	it("el texto de la barra es blanco o negro segun la luminancia del primario", () => {
		expect(deriveTeamTheme(BOCA, "light").chalk).toBe("#ffffff");
		expect(deriveTeamTheme(ALDOSIVI, "light").chalk).toBe("#000000");
	});

	it("fondos y texto neutros planos (sin matiz), iguales para todos los equipos", () => {
		for (const mode of MODES) {
			const a = deriveTeamTheme(BOCA, mode);
			const b = deriveTeamTheme(ALDOSIVI, mode);
			for (const k of [
				"paper",
				"surface",
				"raised",
				"ink",
				"muted",
				"line",
			] as const) {
				expect(a[k]).toBe(b[k]);
				const [r, g, bl] = parseHex(a[k]);
				expect(r).toBe(g);
				expect(g).toBe(bl);
			}
		}
	});

	it("no mezcla ni corre colores: acento, bordes y filetes son colores del equipo o neutros fijos", () => {
		for (const slug of Object.keys(equipos))
			for (const mode of MODES) {
				const neutros = Object.values(deriveTeamTheme({ colors: [] }, mode));
				const ok = new Set([
					...equipos[slug].colors.map((c) => c.toLowerCase()),
					"#ffffff",
					"#000000",
					"#0d0d0d",
					"#767676",
					"#8a8a8a",
					...neutros,
				]);
				const t = deriveTeamTheme(equipos[slug], mode);
				for (const k of [
					"accent",
					"line-strong",
					"frame",
					"gold",
					"bar-accent",
					"chalk",
				] as const)
					expect(ok.has(t[k]), `${slug} ${mode} ${k} ${t[k]}`).toBe(true);
			}
	});

	it("azul y oro: acento azul en claro y dorado en oscuro; dorado en la barra y las placas", () => {
		const l = deriveTeamTheme(BOCA, "light");
		const d = deriveTeamTheme(BOCA, "dark");
		expect(l.accent).toBe("#07458c");
		expect(d.accent).toBe("#f9b919");
		expect(l["bar-accent"]).toBe("#f9b919");
		expect(l.gold).toBe("#f9b919");
	});

	it("primario claro (amarillo): texto negro; el dorado de las placas es el amarillo, sin inventar un verde", () => {
		const t = deriveTeamTheme(ALDOSIVI, "light");
		expect(t.chalk).toBe("#000000");
		expect(t.gold).toBe("#eec709");
		// El verde secundario no contrasta con el amarillo de la barra: el filete usa el texto de la barra.
		expect(t["bar-accent"]).toBe(t.chalk);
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

	it("sin colores: no lanza", () => {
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

		it(`pares propios del tema en ${mode}: acento, bordes, marcos, barra de marca y dorado`, () => {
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
				// Marco de carta: el del equipo solo si se ve (3:1) sobre el fondo; si no, el de siempre.
				if (t.frame !== "#0d0d0d")
					check(slug, "frame/paper", ratio(t.frame, t.paper), 3);
				for (const p of ["pitch", "pitch-deep", "pitch-soft"]) {
					check(slug, `chalk/${p}`, ratio(t.chalk, t[p]), 4.5);
					check(slug, `bar-accent/${p}`, ratio(t["bar-accent"], t[p]), 4.5);
					check(
						slug,
						`${p}/bar-accent (texto del boton)`,
						ratio(t[p], t["bar-accent"]),
						4.5,
					);
				}
				// Texto dorado sobre las placas oscuras de los banners, las tablas y los ajustes.
				check(slug, "gold/placa #1a1a1a", ratio(t.gold, "#1a1a1a"), 4.5);
			}
			expect(malos).toEqual([]);
		});
	}
});

describe("cebra de las tablas con el tema del equipo", () => {
	const slugs = Object.keys(equipos);

	it("hay 130 equipos reales y los 9 extremos", () => {
		expect(teamColorSlugs()).toHaveLength(130);
		expect(Object.keys(EXTREMOS)).toHaveLength(9);
		expect(slugs).toHaveLength(139);
	});

	for (const mode of MODES) {
		it(`texto y numero de cada fila dan AA sobre su fondo en ${mode} (130 equipos y 9 extremos, filas A y B)`, () => {
			const malos: string[] = [];
			for (const slug of slugs) {
				const t = deriveTeamTheme(equipos[slug], mode);
				for (const fila of ["a", "b"] as const) {
					const bg = t[`row-${fila}`];
					for (const k of ["ink", "num"] as const) {
						const r = ratio(t[`row-${fila}-${k}`], bg);
						if (r < 4.5)
							malos.push(`${slug} ${mode} fila ${fila} ${k}: ${r.toFixed(2)}`);
					}
				}
			}
			expect(malos).toEqual([]);
		});
	}

	it("las filas alternan el primario y el secundario del equipo, planos y sin mezclas", () => {
		for (const slug of slugs)
			for (const mode of MODES) {
				const [primary, secondary] = equipos[slug].colors.map((c) =>
					c.toLowerCase(),
				);
				const t = deriveTeamTheme(equipos[slug], mode);
				if (primary) expect(t["row-a"], slug).toBe(primary);
				if (secondary) expect(t["row-b"], slug).toBe(secondary);
				else expect(t["row-b"], slug).toBe(t.surface);
			}
	});

	it("River: filas blancas y rojas; la posicion va en rojo sobre blanco", () => {
		const river = getTeamColors("river-plate");
		const t = deriveTeamTheme(river, "light");
		expect(t["row-a"]).toBe("#ffffff");
		expect(t["row-b"]).toBe(river.colors[1]);
		expect(t["row-a-ink"]).toBe("#000000");
		expect(t["row-a-num"]).toBe(river.colors[1]);
	});

	it("si el otro color no da AA, el numero usa el texto de la fila", () => {
		// Aldosivi: el verde no llega a 4,6 sobre el amarillo.
		const t = deriveTeamTheme(ALDOSIVI, "light");
		expect(t["row-a-num"]).toBe(t["row-a-ink"]);
	});

	it("el marco de cartas y tablas es siempre el de siempre (el tema no agrega borde de color)", () => {
		for (const slug of slugs)
			for (const mode of MODES)
				expect(deriveTeamTheme(equipos[slug], mode).frame, slug).toBe(
					"#0d0d0d",
				);
	});
});

describe("teamThemesCss", () => {
	const css = teamThemesCss({
		"boca-juniors": { colors: ["#07458c", "#f9b919"] },
		riestra: { colors: ["#000000", "#ffffff"] },
	});
	it("declara claro y oscuro por equipo y tres reglas generales", () => {
		expect(css).toContain('html:root[data-team-theme="boca-juniors"]{');
		expect(css).toContain("--tl-accent:#07458c;");
		expect(css).toContain("--tl-frame:#0d0d0d;");
		expect(css).toContain("--tl-row-a:#07458c;");
		expect(css).toContain("--tl-row-b:#f9b919;");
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
	it("con favorito aplica data-fav, data-fav-team y data-team-theme", () => {
		expect(run({ [FAV]: "boca-juniors" })).toEqual({
			"data-fav": "1",
			"data-fav-team": "boca-juniors",
			"data-team-theme": "boca-juniors",
		});
	});
	it("con el toggle apagado deja data-fav y data-fav-team, sin tema", () => {
		expect(run({ [FAV]: "boca-juniors", [TEAM_THEME_KEY]: "0" })).toEqual({
			"data-fav": "1",
			"data-fav-team": "boca-juniors",
		});
	});
	it("sin favorito, slug invalido o storage bloqueado: no escribe ni lanza", () => {
		expect(run({})).toEqual({});
		expect(run({ [FAV]: "Boca Juniors!" })).toEqual({});
		expect(run({ [FAV]: '"><script>' })).toEqual({});
		expect(run("throw")).toEqual({});
	});
});
