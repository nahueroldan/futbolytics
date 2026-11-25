const TZ = "America/Argentina/Buenos_Aires";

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
