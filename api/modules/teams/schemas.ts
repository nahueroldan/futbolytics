import { z } from "zod";

export const TeamTranslationSchema = z.object({
	locale: z.string(),
	name: z.string(),
	short_name: z.string().nullable(),
});

export const TeamWithTranslationsSchema = z.object({
	id: z.string(),
	slug: z.string(),
	short_code: z.string(),
	country_code: z.string(),
	founded_year: z.number().nullable(),
	stadium_name: z.string().nullable(),
	stadium_capacity: z.number().nullable(),
	logo_url: z.string().nullable(),
	name: z.string(),
	short_name: z.string().nullable(),
	translations: z.array(TeamTranslationSchema),
});

export const ListTeamsQuerySchema = z.object({
	locale: z.string().optional(),
	country_code: z.string().optional(),
	page: z.coerce.number().optional(),
	per_page: z.coerce.number().optional(),
});

export const PaginatedTeamsResponseSchema = z.object({
	data: z.array(TeamWithTranslationsSchema),
	meta: z.object({
		total: z.number(),
		page: z.number(),
		per_page: z.number(),
	}),
});

export const TeamResponseSchema = z.object({
	data: TeamWithTranslationsSchema,
});

export const LeaguesResponseSchema = z.object({
	data: z.array(
		z.object({
			id: z.string(),
			slug: z.string(),
			country_code: z.string(),
			tier: z.number(),
			type: z.enum(["league", "cup"]),
			logo_url: z.string().nullable(),
			created_at: z.string(),
			updated_at: z.string(),
		}),
	),
});
