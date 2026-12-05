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
 * - `data-fav-team="<slug>"`: el favorito; el inicio oculta los banners de ese equipo
 *   (ya esta en su carta grande, ver `favoriteBannerCss` en lib/ui/home-banners.ts).
 */
import { contrastRatio, parseHex, type Rgb } from "@/lib/contrast";
import { FAVORITE_KEY } from "@/lib/favorites";
import { readStored, writeStored } from "@/lib/storage";
import type { KitPattern } from "@/lib/teams";
import { patternPaint } from "@/lib/ui/pattern-paint";

export const TEAM_THEME_KEY = "futbolytics:team-colors";

export type ThemeMode = "light" | "dark";

/** Tokens de globals.css que el tema del equipo reemplaza (todos `#rrggbb`). */
export const TEAM_THEME_TOKENS = [
	"paper",
	"surface",
	"raised",
	"ink",
	"muted",
	"line",
	"line-strong",
	"accent",
	"frame",
	"pitch",
	"pitch-deep",
	"pitch-soft",
	"chalk",
	"gold",
	"bar-accent",
	"row-a",
	"row-a-ink",
	"row-a-num",
	"row-b",
	"row-b-ink",
	"row-b-num",
] as const;
export type TeamThemeToken = (typeof TEAM_THEME_TOKENS)[number];
export type TeamThemeTokens = Record<TeamThemeToken, string>;

/** Contraste buscado para texto normal (AA pide 4,5; el margen absorbe el redondeo a hex). */
const TEXT_TARGET = 4.6;
/** Contraste buscado para bordes de controles (AA no-texto pide 3). */
const EDGE_TARGET = 3.2;

/** Placa oscura de los banners, tablas y ajustes (texto dorado encima). */
const PLATE = "#1a1a1a";
const WHITE = "#ffffff";
const BLACK = "#000000";
/** Color por defecto de los marcos de carta (tema de siempre). */
const DEFAULT_FRAME = "#0d0d0d";
/** Sin colores en el escudo: gris medio, como el neutro de las cartas. */
const NO_COLOR = "#6b7280";

/**
 * Neutros PLANOS de lectura (sin matiz): el fondo de la app no toma el color
 * del equipo, que va en la barra, los bordes, los acentos y los botones.
 */
const NEUTRALS: Record<
	ThemeMode,
	Pick<
		TeamThemeTokens,
		"paper" | "surface" | "raised" | "ink" | "muted" | "line"
	>
> = {
	light: {
		paper: "#f2f2f2",
		surface: "#fafafa",
		raised: "#ffffff",
		ink: "#111111",
		muted: "#4a4a4a",
		line: "#d4d4d4",
	},
	dark: {
		paper: "#0f0f0f",
		surface: "#181818",
		raised: "#202020",
		ink: "#f2f2f2",
		muted: "#a6a6a6",
		line: "#2e2e2e",
	},
};
/** Borde de controles neutro (>= 3:1 sobre los tres fondos) cuando ningun color del equipo llega. */
const NEUTRAL_EDGE: Record<ThemeMode, string> = {
	light: "#767676",
	dark: "#8a8a8a",
};

const HEX = /^#[0-9a-f]{6}$/i;

function minContrast(fg: string, bgs: readonly Rgb[]): number {
	const rgb = parseHex(fg);
	return Math.min(...bgs.map((bg) => contrastRatio(rgb, bg)));
}

/** Primer candidato con al menos `min` de contraste sobre todos los fondos; si ninguno, `fallback`. */
function firstReadable(
	candidates: readonly string[],
	bgs: readonly Rgb[],
	min: number,
	fallback: string,
): string {
	return candidates.find((c) => minContrast(c, bgs) >= min) ?? fallback;
}

/** Texto sobre un color: blanco o negro, el que mas contraste da (siempre >= 4,58:1, AA). */
export function onColor(bg: string): string {
	const rgb = parseHex(bg);
	return contrastRatio(parseHex(WHITE), rgb) >=
		contrastRatio(parseHex(BLACK), rgb)
		? WHITE
		: BLACK;
}

/**
 * Tokens del tema de un equipo para un modo. Tema PLANO: usa los colores del
 * escudo tal cual (primario y secundario de `colors.json`), sin mezclas, tintes
 * ni degradados; cuando un color no alcanza AA se cambia el color del TEXTO
 * (blanco, negro o el otro color del equipo), nunca se aclara u oscurece.
 * - paper, surface, raised, ink, muted, line: neutros planos sin matiz (claro u
 *   oscuro) para que las tablas y el texto sigan leyendose igual con cualquier equipo.
 * - pitch / pitch-deep / pitch-soft: la barra de marca, el pie y la barra
 *   inferior movil, todos el color primario plano. chalk es el texto encima:
 *   blanco o negro por luminancia.
 * - bar-accent: borde, activo y foco sobre la barra: el color secundario si
 *   contrasta >= 4,6 con el primario; si no, chalk.
 * - accent (enlaces, foco): el primario o el secundario, el primero que cumple
 *   AA sobre paper, surface y raised; si ninguno, ink.
 * - line-strong (bordes de controles): primario o secundario si dan >= 3:1; si
 *   no, un gris neutro.
 * - frame (marco de cartas y tablas): SIEMPRE el neutro de siempre; el tema no
 *   agrega borde de color a tablas ni cartas.
 * - row-a / row-b: fondos planos de las filas alternadas de las tablas, el
 *   color primario y el secundario (sin secundario, la superficie neutra).
 *   row-*-ink es el texto de la fila (blanco o negro por luminancia, AA) y
 *   row-*-num el numero destacado (posicion, puntos): el OTRO color del equipo si
 *   da >= 4,6 sobre el fondo de la fila; si no, el texto de la fila.
 * - gold (texto y filetes sobre las placas oscuras #1a1a1a): el secundario, o el
 *   primario, o blanco: el primero que cumple AA sobre la placa.
 */
export function deriveTeamTheme(
	team: { colors: readonly string[] },
	mode: ThemeMode,
): TeamThemeTokens {
	const valid = team.colors
		.filter((c) => HEX.test(c))
		.map((c) => c.toLowerCase());
	const primary = valid[0] ?? NO_COLOR;
	const secondary = valid[1] ?? null;
	const base = NEUTRALS[mode];
	const bgs = [base.paper, base.surface, base.raised].map(parseHex);
	const chalk = onColor(primary);

	const accent = firstReadable(
		secondary ? [primary, secondary] : [primary],
		bgs,
		TEXT_TARGET,
		base.ink,
	);
	const lineStrong = firstReadable(
		secondary ? [primary, secondary] : [primary],
		bgs,
		EDGE_TARGET,
		NEUTRAL_EDGE[mode],
	);
	const barAccent = firstReadable(
		secondary ? [secondary] : [],
		[parseHex(primary)],
		TEXT_TARGET,
		chalk,
	);
	const gold = firstReadable(
		[...(secondary ? [secondary] : []), primary],
		[parseHex(PLATE)],
		TEXT_TARGET,
		WHITE,
	);

	const rowA = primary;
	const rowB = secondary ?? base.surface;
	const rowAInk = onColor(rowA);
	const rowBInk = secondary ? onColor(rowB) : base.ink;
	const rowANum = firstReadable(
		secondary ? [secondary] : [],
		[parseHex(rowA)],
		TEXT_TARGET,
		rowAInk,
	);
	const rowBNum = firstReadable(
		[primary],
		[parseHex(rowB)],
		TEXT_TARGET,
		rowBInk,
	);

	return {
		...base,
		"line-strong": lineStrong,
		accent,
		frame: DEFAULT_FRAME,
		"row-a": rowA,
		"row-a-ink": rowAInk,
		"row-a-num": rowANum,
		"row-b": rowB,
		"row-b-ink": rowBInk,
		"row-b-num": rowBNum,
		pitch: primary,
		"pitch-deep": primary,
		"pitch-soft": primary,
		chalk,
		gold,
		"bar-accent": barAccent,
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
 * Franja del encabezado con el patron de la camiseta (`--team-stripe`): las
 * bandas planas de `patternPaint` o, con camiseta lisa, una linea del color de
 * acento de la barra. Decorativa y plana (cortes duros, sin degradados suaves).
 */
export function teamStripe(team: TeamThemeInput, barAccent: string): string {
	return team.pattern && team.pattern !== "solid"
		? patternPaint(team.colors, team.pattern)
		: `linear-gradient(${barAccent}, ${barAccent})`;
}

/** Colores del equipo (y, si se conoce, el patron de su camiseta). */
export type TeamThemeInput = {
	colors: readonly string[];
	pattern?: KitPattern | null;
};

/**
 * CSS de los temas de equipo (app/team-themes.css). Cada equipo declara sus
 * valores claros (`--tl-*`) y oscuros (`--td-*`) y su franja (`--team-stripe`);
 * tres reglas generales, que solo matchean slugs con tema, copian los valores a
 * los tokens segun el modo: igual que los bloques de globals.css (preferencia
 * del sistema salvo Claro a mano, o forzado con data-theme="dark").
 * `html:root` gana por especificidad a esos bloques.
 */
export function teamThemesCss(
	teams: Readonly<Record<string, TeamThemeInput>>,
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
			`html:root${slugAttr(slug)}{${decls("tl", light)}${decls("td", dark)}--team-stripe:${teamStripe(teams[slug], light["bar-accent"])};}`,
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
export const TEAM_THEME_INIT_SCRIPT = `try{var s=localStorage.getItem(${JSON.stringify(FAVORITE_KEY)});if(s&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)){var e=document.documentElement;e.setAttribute("data-fav","1");e.setAttribute("data-fav-team",s);if(localStorage.getItem(${JSON.stringify(TEAM_THEME_KEY)})!=="0")e.setAttribute("data-team-theme",s)}}catch(x){}`;
