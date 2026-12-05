/** Rotacion maxima (grados) de las cartas laterales del carrusel. */
export const MAX_ROTATE = 70;
/** Escala y opacidad minimas a una carta de distancia o mas. */
export const MIN_SCALE = 0.84;
export const MIN_OPACITY = 0.8;
/** Perspectiva (px) de cada carta: la deformacion es solo la del giro 3D, sin curvado. */
export const PERSPECTIVE = 1100;

/** Parametros del giro 3D; en escritorio las laterales giran menos y se leen mas. */
export interface CarouselParams {
	maxRotate: number;
	minScale: number;
}
export const MOBILE_PARAMS: CarouselParams = {
	maxRotate: MAX_ROTATE,
	minScale: MIN_SCALE,
};
export const DESKTOP_PARAMS: CarouselParams = {
	maxRotate: 35,
	minScale: 0.9,
};

export interface CardTransform {
	/** Giro en Y (grados): 0 en el centro, negativo a la derecha y positivo a la izquierda (miran al centro). */
	rotate: number;
	scale: number;
	opacity: number;
	/** Valor listo para `style.transform`. */
	transform: string;
}

const clamp = (n: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, n));

/**
 * Transformacion de una carta segun su distancia al centro, medida en pasos de
 * carta (0 = centrada, 1 = la vecina, -1 = la vecina de la izquierda). Solo
 * rotateY + scale + opacity, sin deformar. A partir de una carta de distancia
 * se queda en el maximo.
 */
export function cardTransform(
	distance: number,
	params: CarouselParams = MOBILE_PARAMS,
): CardTransform {
	const { maxRotate, minScale } = params;
	const d = Number.isFinite(distance) ? distance : 0;
	const t = clamp(Math.abs(d), 0, 1);
	// 0 + 0 evita el -0 cuando la carta esta centrada.
	const rotate = (d === 0 ? 0 : -Math.sign(d) * maxRotate * t) + 0;
	const scale = 1 - (1 - minScale) * t;
	const opacity = 1 - (1 - MIN_OPACITY) * t;
	const r = round(rotate);
	const s = round(scale);
	return {
		rotate: r,
		scale: s,
		opacity: round(opacity),
		transform: `perspective(${PERSPECTIVE}px) rotateY(${r}deg) scale(${s})`,
	};
}

/**
 * Distancia (en pasos de carta) del centro de una carta al centro visible del
 * carrusel. `itemCenter` y `viewCenter` en px, `pitch` = ancho de carta + hueco.
 */
export function cardDistance(
	itemCenter: number,
	viewCenter: number,
	pitch: number,
): number {
	return pitch > 0 ? (itemCenter - viewCenter) / pitch : 0;
}

/** Geometria del carrusel: ancho visible, margen lateral (`inset`), ancho de carta y paso (carta + hueco). */
export interface CarouselGeometry {
	count: number;
	viewport: number;
	inset: number;
	itemWidth: number;
	pitch: number;
}

/**
 * Posicion (px desde el borde izquierdo visible) donde queda el centro de la
 * carta `index` cuando es la activa. En los extremos (primera y ultima) la carta
 * se alinea al margen del contenido (sin hueco a los costados); las del medio
 * quedan centradas en el area visible, y la segunda y la anteultima hacen la
 * transicion (interpolacion lineal) entre ambos. Si `inset` ya la centra
 * (movil), todas quedan centradas.
 */
export function focusForIndex(index: number, g: CarouselGeometry): number {
	const left = g.inset + g.itemWidth / 2;
	const right = g.viewport - left;
	const fromLeft = index <= g.count - 1 - index;
	const edge = fromLeft ? left : right;
	const t = clamp(Math.min(index, g.count - 1 - index) / 2, 0, 1);
	return edge + (g.viewport / 2 - edge) * t;
}

/** Scroll con el que la carta `index` queda en su foco (`focusForIndex`). */
export function scrollForIndex(index: number, g: CarouselGeometry): number {
	return g.inset + index * g.pitch + g.itemWidth / 2 - focusForIndex(index, g);
}

/**
 * Posicion del foco (px desde el borde izquierdo visible) para un scroll
 * cualquiera: interpola entre los focos de cada carta, asi mientras se
 * desplaza el carrusel el foco se mueve de forma continua.
 */
export function focusX(scroll: number, g: CarouselGeometry): number {
	let prevS = scrollForIndex(0, g);
	let prevF = focusForIndex(0, g);
	if (scroll <= prevS) return prevF;
	for (let i = 1; i < g.count; i++) {
		const s = scrollForIndex(i, g);
		const f = focusForIndex(i, g);
		if (scroll <= s) {
			return s === prevS
				? f
				: prevF + ((f - prevF) * (scroll - prevS)) / (s - prevS);
		}
		prevS = s;
		prevF = f;
	}
	return prevF;
}

/**
 * `scroll-margin-right` de la carta `index` para que, con `scroll-snap-align:
 * center`, su punto de snap sea `scrollForIndex`. Se alinea por el centro (y no
 * por el borde) porque el area de snap usa la caja ya transformada, y el giro y
 * la escala de las laterales no mueven su centro. Agrandar solo el lado derecho
 * del area corre su centro la mitad del margen.
 */
export function snapMargin(index: number, g: CarouselGeometry): number {
	const center = g.inset + index * g.pitch + g.itemWidth / 2;
	return 2 * (scrollForIndex(index, g) + g.viewport / 2 - center);
}

/** Indice de la carta mas cercana al centro, o -1 sin cartas. */
export function nearestIndex(distances: readonly number[]): number {
	let best = -1;
	let bestAbs = Number.POSITIVE_INFINITY;
	distances.forEach((d, i) => {
		const a = Math.abs(d);
		if (a < bestAbs) {
			bestAbs = a;
			best = i;
		}
	});
	return best;
}

/** Posicion con ceros a la izquierda ("001"); `n` invalido devuelve "---". */
export function padPosition(n: number | null | undefined, width = 3): string {
	if (n === null || n === undefined || !Number.isFinite(n) || n < 0) {
		return "-".repeat(width);
	}
	return String(Math.trunc(n)).padStart(width, "0");
}

/**
 * Tamano (en cqw, relativo al ancho de la carta) del nombre del club: grande
 * para nombres cortos y mas chico para los largos, para que entre en la
 * pestana de la placa sin cortarse.
 */
export function nameSize(name: string, max = 6.4, budget = 108): number {
	const len = Math.max(name.trim().length, 1);
	return round(Math.min(max, budget / len));
}

/**
 * Nombres que no entran en la pestana de la carta a 12px (el piso de la tipografia
 * movil) a 360px: se muestran abreviados SOLO en el carrusel; el nombre completo
 * sigue en el resto de las vistas y en los nombres accesibles.
 */
const CAROUSEL_NAMES: Record<string, string> = {
	"Central Córdoba (Santiago del Estero)": "Central Córdoba (SdE)",
};

/** Nombre del club para el titulo de la carta del carrusel (abreviado si es muy largo). */
export function carouselName(name: string): string {
	return CAROUSEL_NAMES[name] ?? name;
}

function round(n: number): number {
	return Math.round(n * 100) / 100;
}
