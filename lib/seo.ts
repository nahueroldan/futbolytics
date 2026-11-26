import type { Metadata } from "next";
import { defaultLocale, locales } from "@/lib/i18n";

/**
 * Canonical y hreflang de una pagina. `path` va sin idioma y sin barra final
 * ("" para la home, "/tablas/anual"). Las URLs son relativas: se resuelven con
 * metadataBase (SITE_URL) del layout.
 */
export function seoAlternates(
	locale: string,
	path: string,
): NonNullable<Metadata["alternates"]> {
	const clean = path === "/" ? "" : path.replace(/\/$/, "");
	return {
		canonical: `/${locale}${clean}`,
		languages: {
			...Object.fromEntries(locales.map((l) => [l, `/${l}${clean}`])),
			"x-default": `/${defaultLocale}${clean}`,
		},
	};
}

/** Une segmentos opcionales de una ruta catch-all en "/a/b". */
export function joinPath(...parts: (string | string[] | undefined)[]): string {
	const segs = parts.flatMap((p) => (p === undefined ? [] : [p].flat()));
	return segs.length ? `/${segs.join("/")}` : "";
}
