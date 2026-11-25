/**
 * Funciones puras para extraer los colores dominantes de un escudo a partir de
 * pixeles RGBA. Sin dependencias: las usa scripts/crests/extract-colors.ts y se
 * testean con imagenes sinteticas.
 */

export type RGB = readonly [number, number, number];
export type HSL = readonly [number, number, number]; // h 0-360, s 0-1, l 0-1

export const WHITE_L = 0.92;
export const BLACK_L = 0.1;
/** Distancia perceptual minima (CIE76 en Lab) entre dos colores elegidos. */
export const MIN_DISTANCE = 28;
/** Un color debe cubrir al menos esta fraccion del area util. */
export const MIN_AREA_SHARE = 0.04;
export const MAX_COLORS = 3;

const clamp = (n: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, n));

export function rgbToHex([r, g, b]: RGB): string {
	return `#${[r, g, b]
		.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0"))
		.join("")}`;
}

export function hexToRgb(hex: string): RGB {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	if (!m) throw new Error(`Color hex invalido: ${hex}`);
	const n = Number.parseInt(m[1], 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHsl([r, g, b]: RGB): HSL {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	const d = max - min;
	if (d === 0) return [0, 0, l];
	const s = d / (1 - Math.abs(2 * l - 1));
	let h: number;
	if (max === rn) h = ((gn - bn) / d) % 6;
	else if (max === gn) h = (bn - rn) / d + 2;
	else h = (rn - gn) / d + 4;
	h *= 60;
	if (h < 0) h += 360;
	return [h, s, l];
}

/** Luminancia relativa percibida 0-1 (Rec. 709, sobre valores sRGB sin linealizar). */
export function lightness([r, g, b]: RGB): number {
	return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function srgbToLinear(v: number): number {
	const c = v / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function rgbToLab([r, g, b]: RGB): [number, number, number] {
	const lr = srgbToLinear(r);
	const lg = srgbToLinear(g);
	const lb = srgbToLinear(b);
	const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
	const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
	const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
	const f = (t: number) =>
		t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29;
	return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Distancia perceptual (CIE76, euclidea en Lab). 0 = identicos; ~100 = blanco vs negro. */
export function colorDistance(a: RGB, b: RGB): number {
	const [l1, a1, b1] = rgbToLab(a);
	const [l2, a2, b2] = rgbToLab(b);
	return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export type Candidate = { rgb: RGB; weight: number; area: number };

const HUE_BINS = 24;
const SAT_BINS = 3;
const LIGHT_BINS = 3;

/**
 * Cuantiza los pixeles en bins de matiz/saturacion/luminosidad. Ignora los
 * transparentes (alpha < 128). Cada bin acumula area (cantidad de pixeles) y
 * peso (area * (0.35 + saturacion)), de modo que un color vivo pese mas que un
 * gris del mismo tamano. Devuelve el color promedio de cada bin.
 *
 * Con `keepNeutrals = false` descarta casi blancos (L > 0.92) y casi negros
 * (L < 0.10).
 */
export function quantize(
	pixels: Uint8Array | Uint8ClampedArray | Buffer,
	channels: 3 | 4 = 4,
	keepNeutrals = false,
): Candidate[] {
	const bins = new Map<
		number,
		{ r: number; g: number; b: number; area: number; weight: number }
	>();
	for (let i = 0; i + channels <= pixels.length; i += channels) {
		if (channels === 4 && pixels[i + 3] < 128) continue;
		const rgb: RGB = [pixels[i], pixels[i + 1], pixels[i + 2]];
		const [h, s, l] = rgbToHsl(rgb);
		if (!keepNeutrals && (l > WHITE_L || l < BLACK_L)) continue;
		// Los grises no tienen matiz fiable: van a un bin propio por luminosidad.
		const neutral = s < 0.12;
		const key = neutral
			? -1 - Math.min(LIGHT_BINS - 1, Math.floor(l * LIGHT_BINS))
			: Math.floor(h / (360 / HUE_BINS)) * 100 +
				Math.min(SAT_BINS - 1, Math.floor(s * SAT_BINS)) * 10 +
				Math.min(LIGHT_BINS - 1, Math.floor(l * LIGHT_BINS));
		const bin = bins.get(key) ?? { r: 0, g: 0, b: 0, area: 0, weight: 0 };
		bin.r += rgb[0];
		bin.g += rgb[1];
		bin.b += rgb[2];
		bin.area += 1;
		bin.weight += 0.35 + s;
		bins.set(key, bin);
	}
	return [...bins.values()].map((b) => ({
		rgb: [b.r / b.area, b.g / b.area, b.b / b.area] as RGB,
		area: b.area,
		weight: b.weight,
	}));
}

/**
 * Elige hasta `max` colores distintos: ordena por peso, descarta manchas
 * diminutas (< MIN_AREA_SHARE del area total) y los que estan a menos de
 * MIN_DISTANCE de uno ya elegido. Devuelve ordenados por area.
 */
export function pickColors(
	candidates: Candidate[],
	max = MAX_COLORS,
	minDistance = MIN_DISTANCE,
): Candidate[] {
	const total = candidates.reduce((n, c) => n + c.area, 0);
	if (total === 0) return [];
	const picked: Candidate[] = [];
	for (const c of [...candidates].sort((a, b) => b.weight - a.weight)) {
		if (picked.length >= max) break;
		if (c.area / total < MIN_AREA_SHARE) continue;
		if (picked.some((p) => colorDistance(p.rgb, c.rgb) < minDistance)) continue;
		picked.push(c);
	}
	// Reasigna al area de cada elegido la de los bins parecidos que descartamos,
	// para que el orden final por area refleje cuanto cubre realmente cada color.
	for (const c of candidates) {
		if (picked.includes(c)) continue;
		let nearest: Candidate | null = null;
		let best = Number.POSITIVE_INFINITY;
		for (const p of picked) {
			const d = colorDistance(p.rgb, c.rgb);
			if (d < best) {
				best = d;
				nearest = p;
			}
		}
		if (nearest && best < minDistance * 1.6) {
			nearest.area += c.area;
		}
	}
	return picked.sort((a, b) => b.area - a.area);
}

export type DominantColors = {
	colors: string[];
	primary: string;
	secondary: string;
};

/**
 * Colores dominantes de un buffer RGBA. Si tras descartar casi blancos y casi
 * negros no queda nada (o queda poco, p. ej. un escudo blanquinegro), se repite
 * conservando los neutros, de modo que salgan blanco y/o negro.
 */
export function dominantColors(
	pixels: Uint8Array | Uint8ClampedArray | Buffer,
	channels: 3 | 4 = 4,
): DominantColors {
	let picked = pickColors(quantize(pixels, channels, false));
	if (picked.length === 0) {
		picked = pickColors(quantize(pixels, channels, true));
	}
	const colors = picked.map((c) => rgbToHex(c.rgb));
	if (colors.length === 0) colors.push("#ffffff");
	return {
		colors,
		primary: colors[0],
		secondary: colors[1] ?? colors[0],
	};
}
