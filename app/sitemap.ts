import type { MetadataRoute } from "next";
import { getTeams } from "@/lib/data";
import { FEATURES } from "@/lib/features";
import { locales } from "@/lib/i18n";

// Lee los equipos de la base en cada request: el build no necesita DB.
export const dynamic = "force-dynamic";

const STATIC_PATHS = [
	"",
	"/tablas",
	"/fixture",
	"/llaves",
	"/estadisticas",
	"/equipos",
	"/promedios",
	...(FEATURES.simulator ? ["/simulador"] : []),
	...(FEATURES.methodology ? ["/metodologia"] : []),
];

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

	return locales.flatMap((locale) =>
		[...STATIC_PATHS, ...teamPaths].map((path) => ({
			url: `${site}/${locale}${path}`,
		})),
	);
}
