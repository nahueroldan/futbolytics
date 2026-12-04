/**
 * Navegacion por dia del fixture. Las claves de dia son "YYYY-MM-DD" en hora de
 * Argentina (ver `dayKey` en lib/format.ts). Funciones puras, sin I/O.
 */

import { getDefaultCompetitionEntry } from "@/lib/competitions";

const TZ = getDefaultCompetitionEntry().timeZone;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True si `s` es una fecha calendario valida con forma YYYY-MM-DD. */
export function isDayKey(s: string): boolean {
	const m = DAY_RE.exec(s);
	if (!m) return false;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const date = new Date(Date.UTC(y, mo - 1, d));
	return (
		date.getUTCFullYear() === y &&
		date.getUTCMonth() === mo - 1 &&
		date.getUTCDate() === d
	);
}

/** Dia de hoy (o de `now`) en hora de Argentina, como YYYY-MM-DD. */
export function argentinaDayKey(now: Date = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
}

export interface AdjacentDays {
	prev: string | null;
	next: string | null;
}

/**
 * Dia anterior y siguiente CON partidos respecto de `current`. `days` debe
 * estar ordenado ascendente; `current` no necesita estar en la lista.
 */
export function adjacentDays(days: string[], current: string): AdjacentDays {
	let prev: string | null = null;
	let next: string | null = null;
	for (const d of days) {
		if (d < current) prev = d;
		else if (d > current && next === null) next = d;
	}
	return { prev, next };
}

/**
 * Dia al que lleva el boton "Hoy": hoy si tiene partidos; si no, el proximo dia
 * con partidos; si ya termino todo, el ultimo. null si no hay dias.
 */
export function resolveToday(days: string[], today: string): string | null {
	if (days.length === 0) return null;
	if (days.includes(today)) return today;
	return days.find((d) => d > today) ?? days[days.length - 1];
}
