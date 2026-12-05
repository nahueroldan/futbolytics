/**
 * Tema con los colores del equipo favorito (Ajustes > "Usar colores de mi equipo").
 *
 * Logica pura: derivacion de tokens con contraste AA, generacion de
 * app/team-themes.css (un bloque por equipo, ver scripts/team-themes.ts), la
 * preferencia (localStorage) y el script inline del <head> que deja los
 * atributos en <html> antes del primer paint (sin flash).
 *
 * Atributos de <html>:
 * - `data-team-theme="<slug>"`: activa los tokens del equipo (solo con favorito y
 *   el toggle encendido). Sin el atributo (o con un slug sin colores) rige el tema de siempre.
 * - `data-fav="1"`: hay favorito; el inicio reserva y acomoda la carta del equipo.
 */
import { contrastRatio, parseHex, type Rgb } from "@/lib/contrast";
import { FAVORITE_KEY } from "@/lib/favorites";
import { readStored, writeStored } from "@/lib/storage";
import { hexToRgb, rgbToHex, rgbToHsl } from "@/lib/teams/color-utils";

export const TEAM_THEME_KEY = "futbolytics:team-colors";

export type ThemeMode = "light" | "dark";

/** Tokens de globals.css que el tema del equipo reemplaza (todos `#rrggbb`). */
export const TEAM_THEME_TOKENS = [
	"paper",
	"surface",
	"raised",
	"line",
	"line-strong",
	"accent",
	"pitch",
	"pitch-deep",
	"pitch-soft",
	"gold",
] as const;
export type TeamThemeToken = (typeof TEAM_THEME_TOKENS)[number];
export type TeamThemeTokens = Record<TeamThemeToken, string>;

/** Contraste buscado para texto normal (AA pide 4,5; el margen absorbe el redondeo a hex). */
const TEXT_TARGET = 4.6;
/** Contraste buscado para bordes de controles (AA no-texto pide 3). */
const EDGE_TARGET = 3.2;

const CHALK = parseHex("#f4f7f1");
/** Placa oscura de los banners, tablas y ajustes (texto dorado encima). */
const PLATE = "#1a1a1a";

const clamp = (n: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, n));

/** h 0-360, s y l 0-1 -> `#rrggbb`. */
export function hslToHex(h: number, s: number, l: number): string {
	const a = s * Math.min(l, 1 - l);
	const f = (n: number) => {
		const k = (n + h / 30) % 12;
		return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
	};
	return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

function minContrast(fg: string, bgs: readonly Rgb[]): number {
	const rgb = parseHex(fg);
	return Math.min(...bgs.map((bg) => contrastRatio(rgb, bg)));
}

/**
 * Colores del escudo que se leen como "color" y no como blanco, negro o gris
 * (saturacion >= 0,25 y luminosidad entre 0,12 y 0,9). Los escudos
 * blanquinegros no tienen semilla: el tema queda neutro (gris).
 */
function chromaticSeeds(colors: readonly string[]) {
	return colors
		.map((c) => rgbToHsl(hexToRgb(c)))
		.filter(([, s, l]) => s >= 0.25 && l >= 0.12 && l <= 0.9);
}

/**
 * Tokens del tema de un equipo para un modo, a partir de los colores de su escudo.
 * - Fondos (paper, surface, raised, line): casi neutros con un tinte suave del
 *   matiz del equipo, muy claros (claro) o muy oscuros (oscuro).
 * - accent: el color del equipo, corrido en luminosidad (oscurecido en claro,
 *   aclarado en oscuro) hasta cumplir AA como texto sobre paper, surface y raised.
 *   Si el color ya cumple, no se toca.
 * - line-strong: borde de controles con 3:1 como minimo sobre los tres fondos.
 * - pitch / pitch-deep / pitch-soft: barra de marca, pie y barra inferior, en el
 *   matiz del equipo y siempre oscuros (el texto chalk encima cumple AA).
 * - gold: acento de la barra (segundo color del equipo si lo hay), de
 *   luminosidad media-alta: legible sobre las placas oscuras y con texto pitch-deep encima.
 * Escudo sin color (blanco, negro, gris): todo en grises.
 */
export function deriveTeamTheme(
	team: { colors: readonly string[] },
	mode: ThemeMode,
): TeamThemeTokens {
	const seeds = chromaticSeeds(team.colors);
	const first = seeds[0];
	const h = first ? first[0] : 0;
	const s = first ? Math.min(first[1], 0.9) : 0;
	const tint = Math.min(s, 0.45);
	const light = mode === "light";

	const paper = light
		? hslToHex(h, tint * 0.6, 0.915)
		: hslToHex(h, tint * 0.5, 0.055);
	const surface = light
		? hslToHex(h, tint * 0.4, 0.975)
		: hslToHex(h, tint * 0.45, 0.085);
	const raised = light ? "#ffffff" : hslToHex(h, tint * 0.4, 0.12);
	const line = light
		? hslToHex(h, tint * 0.3, 0.82)
		: hslToHex(h, tint * 0.35, 0.18);
	const bgs = [paper, surface, raised].map(parseHex);

	// Semilla del acento: el color del equipo (o, sin color, la luminosidad del primero).
	const base = first ?? rgbToHsl(hexToRgb(team.colors[0] ?? "#6b7280"));
	let accentL = base[2];
	const step = light ? -0.01 : 0.01;
	let accent = hslToHex(h, s, accentL);
	for (let i = 0; i < 100 && minContrast(accent, bgs) < TEXT_TARGET; i++) {
		accentL = clamp(accentL + step, 0, 1);
		accent = hslToHex(h, s, accentL);
	}

	let edgeL = light ? 0.6 : 0.35;
	let lineStrong = hslToHex(h, tint * 0.25, edgeL);
	for (let i = 0; i < 100 && minContrast(lineStrong, bgs) < EDGE_TARGET; i++) {
		edgeL = clamp(edgeL + step, 0, 1);
		lineStrong = hslToHex(h, tint * 0.25, edgeL);
	}

	// Barra de marca: oscura en el matiz del equipo. Un matiz de mucha luminancia
	// (amarillo, celeste) se oscurece mas para que el texto chalk siga leyendose.
	const chrome = Math.min(s, 0.6);
	const [deepL, pitchL, softL] = light
		? [0.13, 0.19, 0.26]
		: [0.07, 0.11, 0.17];
	const fitChalk = (l0: number) => {
		let l = l0;
		let hex = hslToHex(h, chrome, l);
		for (let i = 0; i < 100 && contrastRatio(CHALK, parseHex(hex)) < 6.8; i++) {
			l = clamp(l - 0.01, 0, 1);
			hex = hslToHex(h, chrome, l);
		}
		return hex;
	};
	const pitchDeep = fitChalk(deepL);
	const pitch = fitChalk(pitchL);
	const pitchSoft = fitChalk(softL);

	// Dorado: segundo color del equipo, aclarado hasta leerse sobre toda la barra
	// y las placas #1a1a1a (y con el texto pitch-deep encima, que es mas oscuro).
	const second = seeds[1] ?? first;
	const [gh, gs, gl0] = second
		? [second[0], Math.min(second[1], 0.9), clamp(second[2], 0.6, 0.72)]
		: [0, 0, 0.82];
	const goldBgs = [pitchDeep, pitch, pitchSoft, PLATE].map(parseHex);
	let goldL = gl0;
	let gold = hslToHex(gh, gs, goldL);
	for (let i = 0; i < 100 && minContrast(gold, goldBgs) < TEXT_TARGET; i++) {
		goldL = clamp(goldL + 0.01, 0, 1);
		gold = hslToHex(gh, gs, goldL);
	}

	return {
		paper,
		surface,
		raised,
		line,
		"line-strong": lineStrong,
		accent,
		pitch,
		"pitch-deep": pitchDeep,
		"pitch-soft": pitchSoft,
		gold,
	};
}

const slugAttr = (slug: string) => `[data-team-theme="${slug}"]`;

function decls(prefix: string, tokens: TeamThemeTokens): string {
	return TEAM_THEME_TOKENS.map((t) => `--${prefix}-${t}:${tokens[t]};`).join(
		"",
	);
}
function mapping(prefix: string): string {
	return TEAM_THEME_TOKENS.map((t) => `--${t}:var(--${prefix}-${t});`).join("");
}

/**
 * CSS de los temas de equipo (app/team-themes.css). Cada equipo declara sus
 * valores claros (`--tl-*`) y oscuros (`--td-*`); tres reglas generales, que
 * solo matchean slugs con tema, los copian a los tokens segun el modo: igual
 * que los bloques de globals.css (preferencia del sistema salvo Claro a mano, o
 * forzado con data-theme="dark"). `html:root` gana por especificidad a esos bloques.
 */
export function teamThemesCss(
	teams: Readonly<Record<string, { colors: readonly string[] }>>,
): string {
	const slugs = Object.keys(teams);
	const any = `html:root:is(${slugs.map(slugAttr).join(",")})`;
	const out = [
		"/* Generado por `npm run themes:build` (scripts/team-themes.ts) desde lib/teams/colors.json. No editar a mano. */",
		`${any}{${mapping("tl")}}`,
		`@media (prefers-color-scheme:dark){${any}:not([data-theme="light"]){${mapping("td")}}}`,
		`${any}[data-theme="dark"]{${mapping("td")}}`,
	];
	for (const slug of slugs) {
		const light = deriveTeamTheme(teams[slug], "light");
		const dark = deriveTeamTheme(teams[slug], "dark");
		out.push(
			`html:root${slugAttr(slug)}{${decls("tl", light)}${decls("td", dark)}}`,
		);
	}
	return `${out.join("\n")}\n`;
}

/** Preferencia "Usar colores de mi equipo": encendida salvo que se haya apagado a mano. */
export function parseTeamColorsEnabled(raw: string | null): boolean {
	return raw !== "0";
}

export function readTeamColorsEnabled(
	storage: Pick<Storage, "getItem"> | null | undefined,
): boolean {
	return parseTeamColorsEnabled(readStored(storage, TEAM_THEME_KEY));
}

/** Encendido (default) borra la clave; apagado guarda "0". */
export function writeTeamColorsEnabled(
	storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
	enabled: boolean,
): boolean {
	return writeStored(storage, TEAM_THEME_KEY, enabled ? null : "0");
}

/** Slug a aplicar como tema: el favorito si el toggle esta encendido, si no null. */
export function activeTeamTheme(
	favorite: string | null,
	enabled: boolean,
): string | null {
	return enabled ? favorite : null;
}

export function applyTeamTheme(slug: string | null) {
	const root = document.documentElement;
	if (slug) root.setAttribute("data-team-theme", slug);
	else root.removeAttribute("data-team-theme");
}

/**
 * Script inline para el <head>: con favorito valido deja `data-fav` y, si el
 * toggle no esta apagado, `data-team-theme` antes de pintar. Mismo criterio que
 * `parseFavorite` y `parseTeamColorsEnabled`.
 */
export const TEAM_THEME_INIT_SCRIPT = `try{var s=localStorage.getItem(${JSON.stringify(FAVORITE_KEY)});if(s&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)){var e=document.documentElement;e.setAttribute("data-fav","1");if(localStorage.getItem(${JSON.stringify(TEAM_THEME_KEY)})!=="0")e.setAttribute("data-team-theme",s)}}catch(x){}`;
