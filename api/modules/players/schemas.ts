import { z } from "zod";

export const NationalitySchema = z.object({
	code: z.string(),
	name: z.string(),
	flag_url: z.string().nullable(),
});

export const PositionSchema = z.object({
	code: z.string(),
	label: z.string(),
});

export const TeamRefSchema = z.object({
	id: z.string(),
	slug: z.string(),
	name: z.string(),
});

export const PlayerWithDetailsSchema = z.object({
	id: z.string(),
	slug: z.string(),
	name: z.string(),
	shirt_number: z.number().nullable(),
	position: PositionSchema,
	nationality: NationalitySchema,
	date_of_birth: z.string().nullable(),
	height_cm: z.number().nullable(),
	weight_kg: z.number().nullable(),
	photo_url: z.string().nullable(),
});

export const PlayerDetailSchema = PlayerWithDetailsSchema.extend({
	team: TeamRefSchema,
});

export const SquadResponseSchema = z.object({
	team: TeamRefSchema,
	squad: z.array(PlayerWithDetailsSchema),
});

export const SquadResponseWrapperSchema = z.object({
	data: SquadResponseSchema,
});

export const PlayerDetailResponseWrapperSchema = z.object({
	data: PlayerDetailSchema,
});
