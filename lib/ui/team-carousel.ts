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

/**
 * Pendiente con la que el "punto de enfoque" del carrusel se desplaza por la
 * pantalla mientras se hace scroll. Con scroll 0 la primera carta esta en su
 * lugar (a `inset` del borde, p. ej. alineada con el contenido) y con el scroll
 * maximo la ultima termina a `inset` del borde derecho; en el medio el foco
 * queda centrado. Asi no hay hueco a los costados. Si todo entra en la
 * pantalla, o si `inset` deja la carta centrada (movil), la pendiente es 0 y el
 * foco es fijo.
 */
export function focusSlope(
	viewport: number,
	inset: number,
	itemWidth: number,
	scrollMax: number,
): number {
	if (!(scrollMax > 0)) return 0;
	return (viewport - 2 * inset - itemWidth) / scrollMax;
}

/** Posicion (px desde el borde izquierdo del scroller) del foco para un scroll dado. */
export function focusX(
	scroll: number,
	inset: number,
	itemWidth: number,
	slope: number,
): number {
	return inset + itemWidth / 2 + slope * scroll;
}

/** Scroll con el que la carta `index` queda en el foco. */
export function scrollForIndex(
	index: number,
	pitch: number,
	slope: number,
): number {
	return (index * pitch) / (1 + slope);
}

/**
 * `scroll-margin-right` de la carta `index` para que, con `scroll-snap-align:
 * center`, su punto de snap sea `scrollForIndex`. Se alinea por el centro (y no
 * por el borde) porque el area de snap usa la caja ya transformada, y el giro y
 * la escala de las laterales no mueven su centro. Agrandar solo el lado derecho
 * del area corre su centro la mitad del margen.
 */
export function snapMargin(
	index: number,
	pitch: number,
	inset: number,
	itemWidth: number,
	viewport: number,
	slope: number,
): number {
	const center = inset + index * pitch + itemWidth / 2;
	return 2 * (scrollForIndex(index, pitch, slope) + viewport / 2 - center);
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

function round(n: number): number {
	return Math.round(n * 100) / 100;
}
