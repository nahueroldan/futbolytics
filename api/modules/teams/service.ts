import type { Team, TeamTranslation } from "@/lib/types";
import type { TeamWithTranslations } from "./types";

export function resolveName(
	translations: TeamTranslation[],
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

export function resolveShortName(
	translations: TeamTranslation[],
	locale: string,
): string | null {
	const preferred = translations.find((t) => t.locale === locale);
	if (preferred) return preferred.short_name;

	const fallback = translations.find((t) => t.locale === "es");
	if (fallback) return fallback.short_name;

	return null;
}

export function mapTeamWithTranslations(
	team: Team,
	translations: TeamTranslation[],
	locale: string,
): TeamWithTranslations {
	return {
		id: team.id,
		slug: team.slug,
		short_code: team.short_code,
		country_code: team.country_code,
		founded_year: team.founded_year,
		stadium_name: team.stadium_name,
		stadium_capacity: team.stadium_capacity,
		logo_url: team.logo_url,
		name: resolveName(translations, locale, team.slug),
		short_name: resolveShortName(translations, locale),
		translations: translations.map((t) => ({
			locale: t.locale,
			name: t.name,
			short_name: t.short_name,
		})),
	};
}

export function groupTranslationsByTeam(
	translations: TeamTranslation[],
): Map<string, TeamTranslation[]> {
	const map = new Map<string, TeamTranslation[]>();
	for (const t of translations) {
		const existing = map.get(t.team_id);
		if (existing) {
			existing.push(t);
		} else {
			map.set(t.team_id, [t]);
		}
	}
	return map;
}
