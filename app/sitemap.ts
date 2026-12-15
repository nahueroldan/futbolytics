import type { MetadataRoute } from "next";
import {
	competitionKey,
	compHomeHref,
	compHref,
	getLiveCompetitions,
} from "@/lib/competitions";
import { getTeams } from "@/lib/data";
import { defaultLocale, locales } from "@/lib/i18n";

// Lee los equipos de la base en cada request: el build no necesita DB.
export const dynamic = "force-dynamic";

/** Rutas globales (sin competencia). */
const GLOBAL_PATHS = ["", "/equipos"];

// Sin SITE_URL no se emite nada (en produccion vale https://futbolytics.nahuroldan.dev).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const site = process.env.SITE_URL?.replace(/\/$/, "");
	if (!site) return [];

	let teamPaths: string[] = [];
	try {
		teamPaths = (await getTeams()).map((t) => `/equipos/${t.slug}`);
	} catch {
		// Sin base disponible: se publican solo las rutas estaticas.
	}

	const globals = locales.flatMap((locale) =>
		[...GLOBAL_PATHS, ...teamPaths].map((path) => ({
			url: `${site}/${locale}${path}`,
		})),
	);

	// Secciones de cada competencia publica, con sus alternates por idioma. Solo
	// las rutas nuevas: ninguna URL vieja (`/es/tablas`...) entra al sitemap.
	// Y el inicio de cada competencia que no sea la por defecto (el de la LPF es `/{locale}`,
	// ya listado en GLOBAL_PATHS: no se duplica).
	const sections = getLiveCompetitions().flatMap((comp) =>
		[
			...(compHomeHref(competitionKey(comp)) === "/"
				? []
				: [compHomeHref(competitionKey(comp))]),
			...comp.sections.map((section) =>
				compHref(competitionKey(comp), section),
			),
		].flatMap((path) => {
			const languages = {
				...Object.fromEntries(locales.map((l) => [l, `${site}/${l}${path}`])),
				"x-default": `${site}/${defaultLocale}${path}`,
			};
			return locales.map((locale) => ({
				url: `${site}/${locale}${path}`,
				alternates: { languages },
			}));
		}),
	);

	return [...globals, ...sections];
}
