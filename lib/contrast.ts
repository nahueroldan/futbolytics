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
/**
 * Mezcla de dos tokens. Con `flat: "1"` (tema plano del equipo, ver
 * lib/ui/team-theme.ts) el texto `chalk` de la barra va SIN atenuar (el CSS lo
 * fuerza): un color primario de luminancia media no deja margen para 80 %.
 */
const mixed = (a: string, pct: number, b: string) => (t: Tokens) =>
	mix(
		parseHex(t[a]),
		a === "chalk" && t.flat === "1" ? 100 : pct,
		parseHex(t[b]),
	);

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
	// --- Menu flotante de ajustes ---
	{
		name: "ajustes: icono del boton flotante pitch-deep / gold",
		min: 4.5,
		fg: c("pitch-deep"),
		bg: c("bar-accent"),
	},
	// --- Barra inferior movil (pildora pitch-deep con borde y placa activa dorados) ---
	{
		name: "barra inferior: item activo pitch-deep / gold",
		min: 4.5,
		fg: c("pitch-deep"),
		bg: c("bar-accent"),
	},
	{
		name: "barra inferior: item inactivo chalk 80% / pitch-deep",
		min: 4.5,
		fg: mixed("chalk", 80, "pitch-deep"),
		bg: c("pitch-deep"),
	},
	{
		name: "barra inferior: borde y foco gold / pitch-deep (3:1)",
		min: 3,
		fg: c("bar-accent"),
		bg: c("pitch-deep"),
	},
	{
		name: "barra inferior: foco chalk del item activo / pitch-deep (3:1)",
		min: 3,
		fg: c("chalk"),
		bg: c("pitch-deep"),
	},
	{
		name: "ajustes: opcion elegida paper / ink",
		min: 4.5,
		fg: c("paper"),
		bg: c("ink"),
	},
	{
		name: "ajustes: texto ink / raised (opciones)",
		min: 4.5,
		fg: c("ink"),
		bg: c("raised"),
	},
	{
		name: "ajustes: borde del boton flotante ink / paper (3:1)",
		min: 3,
		fg: c("ink"),
		bg: c("paper"),
	},
	{
		name: "ajustes: borde de opciones line-strong / surface (3:1)",
		min: 3,
		fg: c("line-strong"),
		bg: c("surface"),
	},
	// --- Rediseño: capas, barra de marca, hero, tablas y controles ---
	{
		name: "barra de marca: chalk / pitch-deep",
		min: 4.5,
		fg: c("chalk"),
		bg: c("pitch-deep"),
	},
	{
		name: "barra de marca: enlace inactivo chalk 80% / pitch-deep",
		min: 4.5,
		fg: mixed("chalk", 80, "pitch-deep"),
		bg: c("pitch-deep"),
	},
	{
		name: "barra de marca: enlace chalk 80% / pitch-soft",
		min: 4.5,
		fg: mixed("chalk", 80, "pitch-soft"),
		bg: c("pitch-soft"),
	},
	{
		name: "barra de marca: borde del boton blanco 70% / pitch-deep (3:1)",
		min: 3,
		fg: mixed("chalk", 55, "pitch-deep"),
		bg: c("pitch-deep"),
	},
	{
		name: "barra de marca: foco gold / pitch-deep (3:1)",
		min: 3,
		fg: c("bar-accent"),
		bg: c("pitch-deep"),
	},
	{
		name: "hero: gold (etiqueta) / pitch",
		min: 4.5,
		fg: c("bar-accent"),
		bg: c("pitch"),
	},
	{
		name: "hero: gold (etiqueta) / pitch-soft",
		min: 4.5,
		fg: c("bar-accent"),
		bg: c("pitch-soft"),
	},
	{
		name: "hero: chalk / pitch-soft",
		min: 4.5,
		fg: c("chalk"),
		bg: c("pitch-soft"),
	},
	{
		name: "hero: chalk 85% / pitch-soft (lead)",
		min: 4.5,
		fg: mixed("chalk", 85, "pitch-soft"),
		bg: c("pitch-soft"),
	},
	{
		name: "pie: chalk 80% / pitch-deep",
		min: 4.5,
		fg: mixed("chalk", 80, "pitch-deep"),
		bg: c("pitch-deep"),
	},
	{
		name: "pestana activa: chalk / pitch",
		min: 4.5,
		fg: c("chalk"),
		bg: c("pitch"),
	},
	{
		name: "acento: paper / accent (barra de balance)",
		min: 4.5,
		fg: c("paper"),
		bg: c("accent"),
	},
	{
		name: "control: borde line-strong / paper (3:1)",
		min: 3,
		fg: c("line-strong"),
		bg: c("paper"),
	},
	{
		name: "control: borde line-strong / raised (3:1)",
		min: 3,
		fg: c("line-strong"),
		bg: c("raised"),
	},
	{
		name: "control: borde line-strong / surface (3:1)",
		min: 3,
		fg: c("line-strong"),
		bg: c("surface"),
	},
	{ name: "capa: ink / raised", min: 4.5, fg: c("ink"), bg: c("raised") },
	{ name: "capa: muted / raised", min: 4.5, fg: c("muted"), bg: c("raised") },
	{
		name: "tabla: ink / encabezado",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("pitch", 11, "surface"),
	},
	{
		name: "tabla: ink / fila cebra",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("ink", 3.5, "surface"),
	},
	{
		name: "tabla: muted / fila cebra",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("ink", 3.5, "surface"),
	},
	{
		name: "tabla: ink / fila en hover",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("ink", 8, "surface"),
	},
	{
		name: "tabla: muted / fila en hover",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("ink", 8, "surface"),
	},
	{
		name: "tabla: zone-playoff / fila clasificada",
		min: 4.5,
		fg: c("zone-playoff"),
		bg: mixed("zone-playoff-bg", 55, "surface"),
	},
	{
		name: "llaves: muted / cabecera de cruce",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("pitch", 8, "surface"),
	},
	{
		name: "encabezado de pagina: ink / degradado final",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("zone-playoff-bg", 70, "surface"),
	},
	{
		name: "encabezado de pagina: muted / degradado final",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("zone-playoff-bg", 70, "surface"),
	},
	{
		name: "favorito: ink / fila favorita en tarjeta",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("fav-bg", 60, "surface"),
	},
	{
		name: "favorito: muted / fila favorita en tarjeta",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("fav-bg", 60, "surface"),
	},
	{
		name: "tarjetas: tooltip del escudo paper / ink",
		min: 4.5,
		fg: c("paper"),
		bg: c("ink"),
	},
	{
		name: "tarjetas: icono trofeo/estrella #1a1200 / dorado (3:1)",
		min: 3,
		fg: () => parseHex("#1a1200"),
		bg: () => parseHex("#f6b93b"),
	},
	{
		name: "tarjetas: etiqueta de fase #1a1200 / dorado",
		min: 4.5,
		fg: () => parseHex("#1a1200"),
		bg: () => parseHex("#f6b93b"),
	},
	{
		name: "tarjetas: chip central blanco / rgb(6 20 13 / .82) sobre blanco",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => mix([6, 20, 13], 82, [255, 255, 255]),
	},
	{
		name: "tarjetas: borde del icono rgb(6 20 13 / .85) / dorado (3:1)",
		min: 3,
		fg: () => mix([6, 20, 13], 85, parseHex("#f6b93b")),
		bg: () => parseHex("#f6b93b"),
	},
	// --- Tarjetas v2: chip del versus y banner del campeon (peor caso: fondo blanco debajo de la transparencia) ---
	{
		name: "versus: hora y dia blancos / chip rgb(6 20 13 / .92) sobre blanco",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => mix([6, 20, 13], 92, [255, 255, 255]),
	},
	{
		name: "versus: fase dorada #f6b93b / chip rgb(6 20 13 / .92) sobre blanco",
		min: 4.5,
		fg: () => parseHex("#f6b93b"),
		bg: () => mix([6, 20, 13], 92, [255, 255, 255]),
	},
	{
		name: "versus: borde dorado del chip / chip oscuro (3:1)",
		min: 3,
		fg: () => parseHex("#f6b93b"),
		bg: () => mix([6, 20, 13], 92, [255, 255, 255]),
	},
	{
		name: "banner: texto blanco / placa rgb(6 20 13 / .8) sobre blanco",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => mix([6, 20, 13], 80, [255, 255, 255]),
	},
	{
		name: "resultado: ink / partido favorito sobre surface",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("fav-bg", 60, "surface"),
	},
	{
		name: "resultado: muted / partido favorito sobre surface",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("fav-bg", 60, "surface"),
	},
	{
		name: "resultado: marca de ganador win / partido favorito (3:1)",
		min: 3,
		fg: c("win"),
		bg: mixed("fav-bg", 60, "surface"),
	},
	{
		name: "resultado: marca de ganador win / surface (3:1)",
		min: 3,
		fg: c("win"),
		bg: c("surface"),
	},
	{
		name: "tarjeta roja: card-red / surface (3:1)",
		min: 3,
		fg: c("card-red"),
		bg: c("surface"),
	},
	{
		name: "tarjeta amarilla: borde card-yellow-edge / surface (3:1)",
		min: 3,
		fg: c("card-yellow-edge"),
		bg: c("surface"),
	},
	{
		name: "llaves: paso actual paper / ink",
		min: 4.5,
		fg: c("paper"),
		bg: c("ink"),
	},
	{
		name: "llaves: muted / paper (pasos y notas)",
		min: 4.5,
		fg: c("muted"),
		bg: c("paper"),
	},
	{
		name: "llaves: borde de paso line-strong / paper (3:1)",
		min: 3,
		fg: c("line-strong"),
		bg: c("paper"),
	},
	{
		name: "versus: franja, fecha muted / surface",
		min: 4.5,
		fg: c("muted"),
		bg: c("surface"),
	},
	{
		name: "versus: franja, hora ink / surface",
		min: 4.5,
		fg: c("ink"),
		bg: c("surface"),
	},
	{
		name: "versus: franja, fase accent / surface",
		min: 4.5,
		fg: c("accent"),
		bg: c("surface"),
	},
	{
		name: "versus: insignia VS ink / paper",
		min: 4.5,
		fg: c("ink"),
		bg: c("paper"),
	},
	{
		name: "versus: borde de la insignia VS line-strong / paper (3:1)",
		min: 3,
		fg: c("line-strong"),
		bg: c("paper"),
	},
	{
		name: "versus: tooltip del nombre paper / ink",
		min: 4.5,
		fg: c("paper"),
		bg: c("ink"),
	},
	{
		name: "versus: marca de favorito #5c3700 / #fbeccb",
		min: 4.5,
		fg: () => parseHex("#5c3700"),
		bg: () => parseHex("#fbeccb"),
	},
	{
		name: "tarjetas: trofeo y estrella #1a1200 / dorado (3:1)",
		min: 3,
		fg: () => parseHex("#1a1200"),
		bg: () => parseHex("#f6b93b"),
	},
	{
		name: "tarjetas: borde de la insignia dorada / dorado (3:1)",
		min: 3,
		fg: () => parseHex("#06140d"),
		bg: () => parseHex("#f6b93b"),
	},
	// --- Tablas y llaves con el lenguaje de cartas (placa #1a1a1a, marco #0d0d0d) ---
	{
		name: "tablas: casillero de clasificado paper / zone-playoff",
		min: 4.5,
		fg: c("paper"),
		bg: c("zone-playoff"),
	},
	{
		name: "promedios: ink / fila de descenso",
		min: 4.5,
		fg: c("ink"),
		bg: mixed("loss", 12, "surface"),
	},
	{
		name: "promedios: muted / fila de descenso",
		min: 4.5,
		fg: c("muted"),
		bg: mixed("loss", 12, "surface"),
	},
	{
		name: "promedios: etiqueta de descenso #ff8a80 / placa #1a1a1a",
		min: 4.5,
		fg: () => parseHex("#ff8a80"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "tablas: cabecera #d4d4d4 / placa #1a1a1a",
		min: 4.5,
		fg: () => parseHex("#d4d4d4"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "info-dialog: resumen #e5e5e5 / placa #1a1a1a",
		min: 4.5,
		fg: () => parseHex("#e5e5e5"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "tablas y llaves: blanco / placa #1a1a1a",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "resultado: icono de detalle chalk / placa + 10% blanco",
		min: 4.5,
		// Con el tema plano del equipo el boton lleva el blanco de siempre (el chalk puede ser negro).
		fg: (t) => (t.flat === "1" ? parseHex("#f4f7f1") : parseHex(t.chalk)),
		bg: () => mix([255, 255, 255], 10, parseHex("#1a1a1a")),
	},
	{
		name: "resultado: icono de detalle abierto pitch-deep / chalk",
		min: 4.5,
		fg: (t) =>
			t.flat === "1" ? parseHex("#1a1a1a") : parseHex(t["pitch-deep"]),
		bg: (t) => (t.flat === "1" ? parseHex("#f4f7f1") : parseHex(t.chalk)),
	},
	{
		name: "resultado: tarjeta roja #ff6b6b / placa #1a1a1a (3:1)",
		min: 3,
		fg: () => parseHex("#ff6b6b"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "resultado: tarjeta amarilla #f6c000 / placa #1a1a1a (3:1)",
		min: 3,
		fg: () => parseHex("#f6c000"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "llaves: fecha y notas #a3a3a3 / placa #1a1a1a",
		min: 4.5,
		fg: () => parseHex("#a3a3a3"),
		bg: () => parseHex("#1a1a1a"),
	},
	// --- Ajustes: bloque Pais/Competencia sobre la placa #1a1a1a ---
	{
		name: "ajustes: opcion #f4f4f4 / placa + 8% blanco",
		min: 4.5,
		fg: () => parseHex("#f4f4f4"),
		bg: () => mix([255, 255, 255], 8, parseHex("#1a1a1a")),
	},
	{
		name: "ajustes: borde de opcion #8c8c8c / placa #1a1a1a (3:1)",
		min: 3,
		fg: () => parseHex("#8c8c8c"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "ajustes: opcion elegida pitch-deep / gold",
		min: 4.5,
		fg: c("pitch-deep"),
		bg: c("bar-accent"),
	},
	{
		name: "ajustes: etiqueta Liga/Copa #d4d4d4 / placa + 8% blanco",
		min: 4.5,
		fg: () => parseHex("#d4d4d4"),
		bg: () => mix([255, 255, 255], 8, parseHex("#1a1a1a")),
	},
	{
		name: "ajustes: nota #d4d4d4 / placa #1a1a1a",
		min: 4.5,
		fg: () => parseHex("#d4d4d4"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "inicio: etiqueta gold del campeon de torneo / placa #1a1a1a",
		min: 4.5,
		fg: (t) => parseHex(t.gold),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "tablas y llaves: dorado / placa #1a1a1a (terminos, ronda, vivo)",
		min: 4.5,
		fg: () => parseHex("#f6b93b"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "tablas y llaves: verde #4fdc9d / placa #1a1a1a (linea de corte, Avanzo)",
		min: 4.5,
		fg: () => parseHex("#4fdc9d"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "llaves: verde #4fdc9d / fila que avanzo (placa + 12% verde)",
		min: 4.5,
		fg: () => parseHex("#4fdc9d"),
		bg: () => mix([79, 220, 157], 12, parseHex("#1a1a1a")),
	},
	{
		name: "llaves: blanco / fila que avanzo (placa + 12% verde)",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => mix([79, 220, 157], 12, parseHex("#1a1a1a")),
	},
	// --- Ficha de equipo: plantel y ultima formacion (texto siempre sobre placa #1a1a1a) ---
	{
		name: "plantel: dorsal dorado / placa #1a1a1a (carta de jugador)",
		min: 4.5,
		fg: () => parseHex("#f6b93b"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "plantel movil: resumen y stats #d4d4d4 / placa #1a1a1a (grupo y fila)",
		min: 4.5,
		fg: () => parseHex("#d4d4d4"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "plantel movil: detalle #d4d4d4 / placa con 7% blanco (celdas de stats)",
		min: 4.5,
		fg: () => parseHex("#d4d4d4"),
		bg: () => mix([255, 255, 255], 7, parseHex("#1a1a1a")),
	},
	{
		name: "plantel movil: foco y chevron dorado / placa #1a1a1a (3:1)",
		min: 3,
		fg: () => parseHex("#f6b93b"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "formacion: placa #1a1a1a / cesped #26804a (borde de la carta, 3:1)",
		min: 3,
		fg: () => parseHex("#1a1a1a"),
		bg: () => parseHex("#26804a"),
	},
	{
		name: "formacion: foco blanco de la carta / cesped #26804a (3:1)",
		min: 3,
		fg: () => parseHex("#ffffff"),
		bg: () => parseHex("#26804a"),
	},
	// Carta de camiseta: la tinta (blanco o negro) y la placa se eligen con
	// `jerseyInk` (lib/ui/jersey-card.ts); el test unitario recorre los 30 equipos.
	{
		name: "carta de camiseta: blanco / placa #1a1a1a (iniciales del avatar)",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => parseHex("#1a1a1a"),
	},
	{
		name: "carta de camiseta: peor caso, tinta negra / gris #767676 (cruce de luminancia)",
		min: 4.5,
		fg: () => parseHex("#000000"),
		bg: () => parseHex("#767676"),
	},
	{
		name: "carta de camiseta: peor caso, tinta blanca / gris #747474 (cruce de luminancia)",
		min: 4.5,
		fg: () => parseHex("#ffffff"),
		bg: () => parseHex("#747474"),
	},
	{
		name: "formacion: lineas de la cancha (blanco 70%) / cesped #26804a (3:1)",
		min: 3,
		fg: () => mix([255, 255, 255], 70, parseHex("#26804a")),
		bg: () => parseHex("#26804a"),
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
