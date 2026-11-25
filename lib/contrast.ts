/**
 * Contraste WCAG 2.x entre colores #rrggbb, y lectura de los tokens de
 * app/globals.css. Se usa en scripts/contrast.ts y en los tests.
 */

export type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
	const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
	if (!m) throw new Error(`Color invalido: ${hex}`);
	const n = Number.parseInt(m[1], 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mezcla en sRGB como `color-mix(in srgb, a pct%, b)`. */
export function mix(a: Rgb, pct: number, b: Rgb): Rgb {
	const p = pct / 100;
	return [0, 1, 2].map((i) => a[i] * p + b[i] * (1 - p)) as Rgb;
}

function channel(v: number): number {
	const s = v / 255;
	return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance([r, g, b]: Rgb): number {
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(fg: Rgb, bg: Rgb): number {
	const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

export type Tokens = Record<string, string>;

function parseBlock(body: string): Tokens {
	const out: Tokens = {};
	for (const m of body.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)) {
		out[m[1]] = m[2];
	}
	return out;
}

/** Tokens claros (`:root`) y oscuros (`:root[data-theme="dark"]`) del CSS. */
export function readThemes(css: string): {
	light: Tokens;
	dark: Tokens;
	darkMedia: Tokens;
} {
	const light = /:root\s*\{([^}]*)\}/.exec(css);
	const dark = /:root\[data-theme="dark"\]\s*\{([^}]*)\}/.exec(css);
	const media =
		/prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/.exec(
			css,
		);
	if (!light || !dark || !media) {
		throw new Error("No se encontraron los bloques de tokens en globals.css");
	}
	return {
		light: parseBlock(light[1]),
		dark: parseBlock(dark[1]),
		darkMedia: parseBlock(media[1]),
	};
}

export interface Pair {
	name: string;
	/** Minimo WCAG: 4.5 texto normal, 3 iconos y bordes de componentes. */
	min: number;
	fg: (t: Tokens) => Rgb;
	bg: (t: Tokens) => Rgb;
}

const c = (k: string) => (t: Tokens) => parseHex(t[k]);
const mixed = (a: string, pct: number, b: string) => (t: Tokens) =>
	mix(parseHex(t[a]), pct, parseHex(t[b]));

export const PAIRS: Pair[] = [
	{ name: "texto: ink / paper", min: 4.5, fg: c("ink"), bg: c("paper") },
	{ name: "texto: ink / surface", min: 4.5, fg: c("ink"), bg: c("surface") },
	{
		name: "secundario: muted / paper",
		min: 4.5,
		fg: c("muted"),
		bg: c("paper"),
	},
	{
		name: "secundario: muted / surface",
		min: 4.5,
		fg: c("muted"),
		bg: c("surface"),
	},
	{
		name: "enlace/foco: accent / paper",
		min: 4.5,
		fg: c("accent"),
		bg: c("paper"),
	},
	{
		name: "enlace/foco: accent / surface",
		min: 4.5,
		fg: c("accent"),
		bg: c("surface"),
	},
	{
		name: "zona: zone-playoff / surface (linea de corte)",
		min: 4.5,
		fg: c("zone-playoff"),
		bg: c("surface"),
	},
	{
		name: "zona: zone-playoff / paper (leyenda)",
		min: 4.5,
		fg: c("zone-playoff"),
		bg: c("paper"),
	},
	{
		name: "zona: ink / fila clasificada",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("zone-playoff-bg", 55, "surface"),
	},
	{
		name: "zona: muted / fila clasificada",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("zone-playoff-bg", 55, "surface"),
	},
	{
		name: "zona: barra zone-playoff / surface (3:1)",
		min: 3,
		fg: c("zone-playoff"),
		bg: c("surface"),
	},
	{ name: "forma: paper / win (G)", min: 4.5, fg: c("paper"), bg: c("win") },
	{ name: "forma: paper / draw (E)", min: 4.5, fg: c("paper"), bg: c("draw") },
	{ name: "forma: paper / loss (P)", min: 4.5, fg: c("paper"), bg: c("loss") },
	{
		name: "resultado: win / surface",
		min: 4.5,
		fg: c("win"),
		bg: c("surface"),
	},
	{
		name: "resultado: draw / surface",
		min: 4.5,
		fg: c("draw"),
		bg: c("surface"),
	},
	{
		name: "resultado: loss / surface",
		min: 4.5,
		fg: c("loss"),
		bg: c("surface"),
	},
	{ name: "resultado: win / paper", min: 4.5, fg: c("win"), bg: c("paper") },
	{ name: "resultado: draw / paper", min: 4.5, fg: c("draw"), bg: c("paper") },
	{ name: "resultado: loss / paper", min: 4.5, fg: c("loss"), bg: c("paper") },
	{
		name: "escudo/hero: chalk / pitch",
		min: 4.5,
		fg: c("chalk"),
		bg: c("pitch"),
	},
	{
		name: "hero: chalk 85% / pitch (lead)",
		min: 4.5,
		fg: mixed("chalk", 85, "pitch"),
		bg: c("pitch"),
	},
	{
		name: "pestana activa: paper / ink",
		min: 4.5,
		fg: c("paper"),
		bg: c("ink"),
	},
	{
		name: "favorito: fav / surface (texto)",
		min: 4.5,
		fg: c("fav"),
		bg: c("surface"),
	},
	{
		name: "favorito: fav / paper (texto)",
		min: 4.5,
		fg: c("fav"),
		bg: c("paper"),
	},
	{
		name: "favorito: fav / fav-bg (texto)",
		min: 4.5,
		fg: c("fav"),
		bg: c("fav-bg"),
	},
	{
		name: "favorito: ink / fila favorita",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("fav-bg", 75, "surface"),
	},
	{
		name: "favorito: muted / fila favorita",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("fav-bg", 75, "surface"),
	},
	{
		name: "favorito: ink / partido favorito",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("fav-bg", 60, "paper"),
	},
	{
		name: "favorito: muted / partido favorito",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("fav-bg", 60, "paper"),
	},
	{
		name: "favorito: fav / partido favorito (texto)",
		min: 4.5,
		fg: c("fav"),
		bg: mixed("fav-bg", 60, "paper"),
	},
	{
		name: "favorito: ink / tarjeta Mi equipo",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("fav-bg", 60, "paper"),
	},
	{
		name: "favorito: estrella fav / surface (3:1)",
		min: 3,
		fg: c("fav"),
		bg: c("surface"),
	},
	{
		name: "foco: accent / paper (3:1)",
		min: 3,
		fg: c("accent"),
		bg: c("paper"),
	},
	{
		name: "foco: accent / surface (3:1)",
		min: 3,
		fg: c("accent"),
		bg: c("surface"),
	},
];

export interface PairResult {
	theme: "light" | "dark";
	name: string;
	ratio: number;
	min: number;
	ok: boolean;
}

export function evaluate(
	theme: "light" | "dark",
	tokens: Tokens,
): PairResult[] {
	return PAIRS.map((p) => {
		const ratio = contrastRatio(p.fg(tokens), p.bg(tokens));
		return { theme, name: p.name, ratio, min: p.min, ok: ratio >= p.min };
	});
}
