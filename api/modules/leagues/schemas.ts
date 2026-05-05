import { z } from "zod";

export const LeagueTranslationSchema = z.object({
	locale: z.string(),
	name: z.string(),
	description: z.string().nullable(),
});

export const LeagueWithTranslationsSchema = z.object({
	id: z.string(),
	slug: z.string(),
	country_code: z.string(),
	tier: z.number(),
	type: z.enum(["league", "cup"]),
	logo_url: z.string().nullable(),
	name: z.string(),
	description: z.string().nullable(),
	translations: z.array(LeagueTranslationSchema),
});

export const SeasonSchema = z.object({
	id: z.string(),
	league_id: z.string(),
	name: z.string(),
	year_start: z.number(),
	year_end: z.number(),
	is_current: z.boolean(),
	created_at: z.string(),
});

export const ListLeaguesQuerySchema = z.object({
	locale: z.string().optional(),
	country_code: z.string().optional(),
	tier: z.coerce.number().optional(),
	page: z.coerce.number().optional(),
	per_page: z.coerce.number().optional(),
});

export const PaginatedLeaguesResponseSchema = z.object({
	data: z.array(LeagueWithTranslationsSchema),
	meta: z.object({
		total: z.number(),
		page: z.number(),
		per_page: z.number(),
	}),
});

export const LeagueResponseSchema = z.object({
	data: LeagueWithTranslationsSchema,
});

export const SeasonsResponseSchema = z.object({
	data: z.array(SeasonSchema),
});

export const standingsQuerySchema = z.object({
	season: z.string().uuid().optional(),
	group: z.enum(["A", "B", "acumulado"]).optional(),
});

export const standingRowSchema = z.object({
	position: z.number().int(),
	group: z.string().nullable(),
	team: z.object({
		id: z.string().uuid(),
		name: z.string(),
		slug: z.string(),
		logo_url: z.string().nullable(),
		short_code: z.string().nullable(),
	}),
	points: z.number().int(),
	played: z.number().int(),
	won: z.number().int(),
	drawn: z.number().int(),
	lost: z.number().int(),
	goals_for: z.number().int(),
	goals_against: z.number().int(),
	goal_difference: z.number().int(),
	form: z.array(z.enum(["W", "D", "L"])),
});
