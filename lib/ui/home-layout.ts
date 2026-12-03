/**
 * Distribucion de la grilla del inicio elegida por el usuario (Ajustes > Inicio).
 * Logica pura: parseo/validacion/serializacion y el script inline del <head>.
 *
 * Solo aplica desde 640 px (en movil siempre 1 columna, por CSS). Se guarda en
 * localStorage (nunca cookie ni lectura en el servidor: las paginas son ISR) y se
 * aplica antes del primer paint con atributos `data-home-*` en <html>.
 */
import { readStored, writeStored } from "@/lib/storage";

export const HOME_LAYOUT_KEY = "futbolytics:home-layout";
export const HOME_LAYOUT_VERSION = 1;

export const RESULTS_COLUMNS = [1, 2, 3] as const;
export const UPCOMING_COLUMNS = ["auto", 1, 2, 3] as const;
export type ResultsColumns = (typeof RESULTS_COLUMNS)[number];
export type UpcomingColumns = (typeof UPCOMING_COLUMNS)[number];

export type HomeLayout = {
	/** "Ultimos resultados": 1, 2 o 3 columnas. */
	results: ResultsColumns;
	/** "Proximos partidos": "auto" (segun la cantidad de tarjetas) o 1, 2, 3. */
	upcoming: UpcomingColumns;
};

export const DEFAULT_HOME_LAYOUT: HomeLayout = { results: 1, upcoming: "auto" };

function isResults(v: unknown): v is ResultsColumns {
	return v === 1 || v === 2 || v === 3;
}
function isUpcoming(v: unknown): v is UpcomingColumns {
	return v === "auto" || v === 1 || v === 2 || v === 3;
}

export function isDefaultHomeLayout(l: HomeLayout): boolean {
	return (
		l.results === DEFAULT_HOME_LAYOUT.results &&
		l.upcoming === DEFAULT_HOME_LAYOUT.upcoming
	);
}

/** JSON guardado -> preferencia valida. Version, JSON o valores invalidos -> defaults (por campo). */
export function parseHomeLayout(raw: string | null): HomeLayout {
	if (!raw) return DEFAULT_HOME_LAYOUT;
	try {
		const o: unknown = JSON.parse(raw);
		if (!o || typeof o !== "object" || Array.isArray(o)) {
			return DEFAULT_HOME_LAYOUT;
		}
		const r = o as Record<string, unknown>;
		if (r.v !== HOME_LAYOUT_VERSION) return DEFAULT_HOME_LAYOUT;
		return {
			results: isResults(r.results) ? r.results : DEFAULT_HOME_LAYOUT.results,
			upcoming: isUpcoming(r.upcoming)
				? r.upcoming
				: DEFAULT_HOME_LAYOUT.upcoming,
		};
	} catch {
		return DEFAULT_HOME_LAYOUT;
	}
}

/** Preferencia -> JSON versionado; los defaults se guardan como null (borra la clave). */
export function serializeHomeLayout(l: HomeLayout): string | null {
	if (isDefaultHomeLayout(l)) return null;
	return JSON.stringify({
		v: HOME_LAYOUT_VERSION,
		results: l.results,
		upcoming: l.upcoming,
	});
}

// useSyncExternalStore exige un snapshot estable: se reusa el objeto mientras el
// texto guardado no cambie.
let cache: { raw: string | null; value: HomeLayout } | null = null;

export function readHomeLayout(
	storage: Pick<Storage, "getItem"> | null | undefined,
): HomeLayout {
	const raw = readStored(storage, HOME_LAYOUT_KEY);
	if (cache && cache.raw === raw) return cache.value;
	const value = parseHomeLayout(raw);
	cache = { raw, value };
	return value;
}

export function writeHomeLayout(
	storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
	layout: HomeLayout,
): boolean {
	return writeStored(storage, HOME_LAYOUT_KEY, serializeHomeLayout(layout));
}

/** Atributos de <html> (`data-home-*`) para una preferencia; "auto" no escribe nada. */
export function homeLayoutAttrs(l: HomeLayout): Record<string, string | null> {
	return {
		"data-home-results": String(l.results),
		"data-home-upcoming": l.upcoming === "auto" ? null : String(l.upcoming),
	};
}

export function applyHomeLayout(l: HomeLayout) {
	const root = document.documentElement;
	for (const [name, value] of Object.entries(homeLayoutAttrs(l))) {
		if (value === null) root.removeAttribute(name);
		else root.setAttribute(name, value);
	}
}

/** Script inline para el <head>: aplica data-home-* antes de pintar (sin CLS). Mismo criterio que parseHomeLayout. */
export const HOME_LAYOUT_INIT_SCRIPT = `try{var o=JSON.parse(localStorage.getItem(${JSON.stringify(HOME_LAYOUT_KEY)}));if(o&&o.v===${HOME_LAYOUT_VERSION}){var e=document.documentElement,r=o.results,u=o.upcoming;if(r===1||r===2||r===3)e.setAttribute("data-home-results",r);if(u===1||u===2||u===3)e.setAttribute("data-home-upcoming",u)}}catch(x){}`;
