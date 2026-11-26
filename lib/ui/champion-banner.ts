import { contrastRatio, mix, parseHex, type Rgb } from "@/lib/contrast";
import type { StandingRow, TeamRef } from "@/lib/data/types";
import {
	AA,
	DARK_TEXT,
	LIGHT_TEXT,
	leaderStops,
	PLATE_ALPHA,
	PLATE_RGB,
	sampleHalf,
} from "@/lib/ui/match-card";

/** Diferencia de puntos con el segundo y quien es (el primero de la tabla entre los demas). */
export interface Margin {
	diff: number;
	rival: TeamRef;
}

/**
 * Ventaja del campeon sobre el segundo de la tabla anual, calculada de las
 * filas: puntos del campeon menos los del mejor de los demas equipos. Con
 * empate de puntos en el segundo puesto se queda con el primero de la lista.
 * Sin otro equipo en la tabla devuelve null.
 */
export function marginOverSecond(
	annual: readonly StandingRow[],
	championSlug: string,
): Margin | null {
	const champ = annual.find((r) => r.team.slug === championSlug);
	if (!champ) return null;
	let second: StandingRow | null = null;
	for (const r of annual) {
		if (r.team.slug === championSlug) continue;
		if (!second || r.points > second.points) second = r;
	}
	return second
		? { diff: champ.points - second.points, rival: second.team }
		: null;
}

/** Opacidad maxima de las bandas claras del fondo (ver `.cbanner::before`). */
export const BAND_ALPHA = 0.08;

export interface BannerStyle {
	/** Degradado diagonal con los colores del escudo. */
	background: string;
	/** Color del texto (`#rrggbb`). */
	color: string;
	/** Placa detras del texto, o null si el texto solo ya llega a AA. */
	plate: string | null;
	/** Peor contraste del texto elegido (con la placa si hay) sobre el degradado y sobre el degradado con las bandas. */
	minContrast: number;
}

function worst(text: Rgb, backgrounds: Rgb[]): number {
	return Math.min(...backgrounds.map((b) => contrastRatio(text, b)));
}

/**
 * Estilo del banner: degradado diagonal (a 135 grados) con los colores del
 * escudo (un color: derivado sutil, como en las tarjetas de lider). El texto
 * se elige por el peor contraste sobre todo el degradado, tanto liso como con
 * las bandas claras encima; si ninguno llega a AA, placa oscura con texto claro.
 */
export function bannerStyle(
	colors: readonly string[] | null | undefined,
): BannerStyle {
	const stops = leaderStops(colors);
	const plain = sampleHalf(stops);
	const banded = plain.map((s) => mix([255, 255, 255], BAND_ALPHA * 100, s));
	const all = [...plain, ...banded];
	const background =
		stops.length === 1
			? stops[0]
			: `linear-gradient(135deg, ${stops.join(", ")})`;
	const light = parseHex(LIGHT_TEXT);
	const dark = parseHex(DARK_TEXT);
	const lightMin = worst(light, all);
	const darkMin = worst(dark, all);
	const best =
		lightMin >= darkMin
			? { c: LIGHT_TEXT, min: lightMin }
			: { c: DARK_TEXT, min: darkMin };
	if (best.min >= AA) {
		return { background, color: best.c, plate: null, minContrast: best.min };
	}
	const plated = all.map((s) => mix(PLATE_RGB, PLATE_ALPHA * 100, s));
	return {
		background,
		color: LIGHT_TEXT,
		plate: `rgb(${PLATE_RGB.join(" ")} / ${PLATE_ALPHA})`,
		minContrast: worst(light, plated),
	};
}

export type ParticleKind = "star" | "rect";

export interface Particle {
	kind: ParticleKind;
	/** Posicion en % del banner. */
	x: number;
	y: number;
	/** Lado (estrella) o largo (rectangulo) en px. */
	size: number;
	/** Rotacion inicial en grados. */
	rot: number;
	/** Duracion del ciclo en segundos y desfase negativo (arranca a mitad de ciclo). */
	dur: number;
	delay: number;
	/** 0 dorado, 1 blanco, 2 claro del equipo (via currentColor del banner). */
	tone: 0 | 1 | 2;
	/** Opacidad en reposo (con movimiento reducido es la unica). */
	opacity: number;
}

/** PRNG mulberry32: mismo `seed`, misma secuencia en cualquier maquina. */
export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Zona central del banner (escudo y su resplandor) donde no se ponen particulas. */
const KEEP_OUT = { x0: 34, x1: 66, y0: 14, y1: 66 };

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Confeti y estrellas del banner: posiciones, tamanos, giros y tiempos salen
 * de un PRNG con semilla fija, asi el HTML estatico no cambia entre builds.
 * Se reparten en todo el banner salvo detras del escudo.
 */
export function confetti(count = 26, seed = 2026): Particle[] {
	const rnd = mulberry32(seed);
	const out: Particle[] = [];
	let guard = 0;
	while (out.length < count && guard++ < count * 50) {
		const x = r1(2 + rnd() * 96);
		const y = r1(4 + rnd() * 92);
		const inside =
			x > KEEP_OUT.x0 && x < KEEP_OUT.x1 && y > KEEP_OUT.y0 && y < KEEP_OUT.y1;
		// Siempre se consumen todos los valores por intento: la secuencia no depende del descarte.
		const kind: ParticleKind = rnd() < 0.4 ? "star" : "rect";
		const size = Math.round(kind === "star" ? 10 + rnd() * 12 : 7 + rnd() * 8);
		const rot = Math.round(rnd() * 360);
		const dur = r1(7 + rnd() * 7);
		const delay = -r1(rnd() * dur);
		const tone = Math.floor(rnd() * 3) as 0 | 1 | 2;
		const opacity = r1(0.45 + rnd() * 0.45);
		if (inside) continue;
		out.push({ kind, x, y, size, rot, dur, delay, tone, opacity });
	}
	return out;
}
