import { z } from "zod";

/**
 * Schema de Promiedos (api.promiedos.com.ar, no oficial) basado en la forma que
 * documentaba el pipeline anterior. NO se pudo verificar en vivo: sin los
 * headers que simulaban ser el sitio, el endpoint responde `{}`.
 * `.passthrough()`: solo se exigen los campos que usamos.
 */
const teamSchema = z.object({ id: z.string(), name: z.string() }).passthrough();

const gameSchema = z
	.object({
		id: z.string(),
		teams: z.array(teamSchema).min(2),
		scores: z.array(z.number()).optional(),
		status: z
			.object({ enum: z.number().int(), name: z.string() })
			.passthrough(),
		/** "DD-MM-YYYY HH:MM", hora local argentina (hipotesis H2, ver promiedos.ts). */
		start_time: z.string().regex(/^\d{1,2}-\d{1,2}-\d{4} \d{1,2}:\d{2}$/),
		stage_round_name: z.string().optional(),
	})
	.passthrough();

const tableRowSchema = z
	.object({
		num: z.number().int().optional(),
		values: z.array(
			z.object({ key: z.string(), value: z.string() }).passthrough(),
		),
		entity: z.object({ object: teamSchema.passthrough() }).passthrough(),
	})
	.passthrough();

export const promiedosSchema = z
	.object({
		league: z.object({ name: z.string(), id: z.string() }).passthrough(),
		tables_groups: z.array(
			z
				.object({
					name: z.string().optional(),
					table: z.object({ rows: z.array(tableRowSchema) }).passthrough(),
				})
				.passthrough(),
		),
		games: z
			.object({
				filters: z.array(
					z
						.object({
							name: z.string(),
							games: z.array(gameSchema).optional(),
						})
						.passthrough(),
				),
			})
			.passthrough(),
	})
	.passthrough();
export type PromiedosResponse = z.infer<typeof promiedosSchema>;

export const PROMIEDOS_KNOWN_ROOT_KEYS = [
	"TTL",
	"league",
	"tables_groups",
	"games",
	"brackets",
	"players_statistics",
] as const;
