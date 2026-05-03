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
