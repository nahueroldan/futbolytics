import { getDefaultCompetitionEntry } from "@/lib/competitions";

/** Zona horaria por defecto: la de la competencia por defecto (LPF). */
const TZ = getDefaultCompetitionEntry().timeZone;

function intlLocale(locale: string): string {
	return locale === "en" ? "en-GB" : "es-AR";
}

export function formatTime(iso: string, locale: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		timeZone: TZ,
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(new Date(iso));
}

export function formatShortDay(iso: string, locale: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		timeZone: TZ,
		weekday: "short",
		day: "numeric",
		month: "short",
	}).format(new Date(iso));
}

export function formatLongDay(iso: string, locale: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		timeZone: TZ,
		weekday: "long",
		day: "numeric",
		month: "long",
	}).format(new Date(iso));
}

/** Clave de dia en hora argentina, para agrupar partidos. */
export function dayKey(iso: string): string {
	return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(
		new Date(iso),
	);
}

export function formatStamp(iso: string, locale: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		timeZone: TZ,
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(new Date(iso));
}

/** Mediodia argentino (UTC-3, sin horario de verano) de una clave YYYY-MM-DD. */
function dayKeyToDate(day: string): Date {
	return new Date(`${day}T12:00:00-03:00`);
}

export function formatDayKeyShort(day: string, locale: string): string {
	return formatShortDay(dayKeyToDate(day).toISOString(), locale);
}

export function formatDayKeyLong(day: string, locale: string): string {
	return formatLongDay(dayKeyToDate(day).toISOString(), locale);
}

export function formatMonthOfDayKey(day: string, locale: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		timeZone: TZ,
		month: "long",
		year: "numeric",
	}).format(dayKeyToDate(day));
}
