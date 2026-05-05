import type { League, LeagueTranslation } from "@/lib/types";
import * as repository from "./repository";
import type { LeagueWithTranslations, StandingRow } from "./types";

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

export async function getStandings(
	leagueSlug: string,
	seasonId?: string,
	group?: string,
): Promise<StandingRow[] | null> {
	let targetSeasonId = seasonId;

	if (!targetSeasonId) {
		const { data: season, error: seasonError } =
			await repository.getCurrentSeasonByLeagueSlug(leagueSlug);
		// reason: Supabase join select ("id, leagues(slug)") lacks a precise TS type
		const typedSeason = season as unknown as Array<{ id: string }>;
		if (seasonError || !typedSeason || typedSeason.length === 0) return null;
		targetSeasonId = typedSeason[0].id;
	}

	if (!targetSeasonId) return null;

	// "acumulado" means no group filter — show all teams combined
	const groupName = group === "acumulado" ? undefined : group;
	const { data, error } = await repository.getStandingsBySeasonId(
		targetSeasonId,
		groupName,
	);
	if (error) throw new Error(error.message);
	if (!data) return [];

	// reason: Supabase join result (`team:teams(...)`) lacks a precise TS type
	return data.map((row: any, index: number) => ({
		position: index + 1,
		group: row.group_name ?? null,
		team: {
			id: row.team?.id ?? "",
			name: row.team?.name ?? "",
			slug: row.team?.slug ?? "",
			logo_url: row.team?.logo_url ?? null,
			short_code: row.team?.short_code ?? null,
		},
		points: row.points ?? 0,
		played: row.played ?? 0,
		won: row.won ?? 0,
		drawn: row.drawn ?? 0,
		lost: row.lost ?? 0,
		goals_for: row.goals_for ?? 0,
		goals_against: row.goals_against ?? 0,
		goal_difference: row.goal_difference ?? 0,
		form: Array.isArray(row.form) ? row.form : [],
	}));
}
