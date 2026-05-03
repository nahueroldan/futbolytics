import type { League, LeagueTranslation } from "@/lib/types";
import type { LeagueWithTranslations } from "./types";

export function resolveName(
	translations: LeagueTranslation[],
	locale: string,
	fallbackSlug: string,
): string {
	const preferred = translations.find((t) => t.locale === locale);
	if (preferred) return preferred.name;

	const fallback = translations.find((t) => t.locale === "es");
	if (fallback) return fallback.name;

	const first = translations[0];
	if (first) return first.name;

	return fallbackSlug;
}

export function resolveDescription(
	translations: LeagueTranslation[],
	locale: string,
): string | null {
	const preferred = translations.find((t) => t.locale === locale);
	if (preferred) return preferred.description;

	const fallback = translations.find((t) => t.locale === "es");
	if (fallback) return fallback.description;

	return null;
}

export function mapLeagueWithTranslations(
	league: League,
	translations: LeagueTranslation[],
	locale: string,
): LeagueWithTranslations {
	return {
		id: league.id,
		slug: league.slug,
		country_code: league.country_code,
		tier: league.tier,
		type: league.type,
		logo_url: league.logo_url,
		name: resolveName(translations, locale, league.slug),
		description: resolveDescription(translations, locale),
		translations: translations.map((t) => ({
			locale: t.locale,
			name: t.name,
			description: t.description,
		})),
	};
}

export function groupTranslationsByLeague(
	translations: LeagueTranslation[],
): Map<string, LeagueTranslation[]> {
	const map = new Map<string, LeagueTranslation[]>();
	for (const t of translations) {
		const existing = map.get(t.league_id);
		if (existing) {
			existing.push(t);
		} else {
			map.set(t.league_id, [t]);
		}
	}
	return map;
}
