import { z } from "zod";

export const fixtureStatusSchema = z.enum([
	"scheduled",
	"live",
	"finished",
	"postponed",
	"cancelled",
]);

export const fixturesQuerySchema = z.object({
	page: z.coerce.number().int().positive().default(1),
	per_page: z.coerce.number().int().positive().max(100).default(20),
	status: fixtureStatusSchema.optional(),
	round: z.coerce.number().int().positive().optional(),
	date: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.optional(),
	team: z.string().optional(),
	season: z.string().uuid().optional(),
});

export const fixtureIdSchema = z.object({
	id: z.string().uuid(),
});

export const fixtureResponseSchema = z.object({
	id: z.string().uuid(),
	season_id: z.string().uuid(),
	match_date: z.string(),
	round: z.number().int(),
	status: fixtureStatusSchema,
	home_score: z.number().int().nullable(),
	away_score: z.number().int().nullable(),
	minute: z.number().int().nullable(),
	home_team: z.object({
		id: z.string().uuid(),
		name: z.string(),
		slug: z.string(),
		logo_url: z.string().nullable(),
		short_code: z.string().nullable(),
	}),
	away_team: z.object({
		id: z.string().uuid(),
		name: z.string(),
		slug: z.string(),
		logo_url: z.string().nullable(),
		short_code: z.string().nullable(),
	}),
	stadium: z
		.object({
			id: z.string().uuid(),
			name: z.string(),
			city: z.string().nullable(),
			capacity: z.number().int().nullable(),
		})
		.nullable(),
	referee: z
		.object({
			id: z.string().uuid(),
			name: z.string(),
			nationality: z.string().nullable(),
		})
		.nullable(),
	tv_channels: z.array(
		z.object({
			id: z.string().uuid(),
			name: z.string(),
			country_code: z.string().nullable(),
			logo_url: z.string().nullable(),
			streaming: z.boolean(),
		}),
	),
});
