import { z } from "zod";

/**
 * Schemas de ESPN (site.api.espn.com, no oficial). `.passthrough()` en todos:
 * solo se exigen los campos que usamos; las claves nuevas generan warning
 * (ver `findUnknownKeys`), no fallo.
 */
const competitorSchema = z
	.object({
		homeAway: z.enum(["home", "away"]),
		score: z.string(),
		/** Tanda de penales (solo en partidos definidos por penales). */
		shootoutScore: z.union([z.number(), z.string()]).optional(),
		team: z.object({ id: z.string(), displayName: z.string() }).passthrough(),
	})
	.passthrough();

const competitionSchema = z
	.object({
		date: z.string().optional(),
		status: z
			.object({
				type: z
					.object({
						name: z.string(),
						state: z.enum(["pre", "in", "post"]),
						completed: z.boolean(),
					})
					.passthrough(),
			})
			.passthrough(),
		group: z.object({ name: z.string() }).passthrough().nullish(),
		competitors: z.array(competitorSchema).length(2),
		/** Partido de ida (1) o vuelta (2) en cruces de ida y vuelta. */
		leg: z
			.object({ value: z.number().int().optional() })
			.passthrough()
			.nullish(),
		/**
		 * Jugadas clave (goles y tarjetas). Se valida cada una por separado en
		 * `normalizeMatchEvents`: una jugada rara no debe invalidar el scoreboard.
		 */
		details: z.array(z.unknown()).optional(),
	})
	.passthrough();

/** Jugada clave de `competitions[0].details[]` (verificado sobre el scoreboard real). */
export const espnDetailSchema = z
	.object({
		type: z.object({ id: z.string(), text: z.string() }).passthrough(),
		clock: z
			.object({
				value: z.number().optional(),
				displayValue: z.string().optional(),
			})
			.passthrough()
			.optional(),
		team: z.object({ id: z.string() }).passthrough(),
		scoringPlay: z.boolean().optional(),
		yellowCard: z.boolean().optional(),
		redCard: z.boolean().optional(),
		penaltyKick: z.boolean().optional(),
		ownGoal: z.boolean().optional(),
		shootout: z.boolean().optional(),
		athletesInvolved: z
			.array(
				z
					.object({
						displayName: z.string().optional(),
						jersey: z.string().optional(),
					})
					.passthrough(),
			)
			.optional(),
	})
	.passthrough();
export type EspnDetail = z.infer<typeof espnDetailSchema>;

const eventSchema = z
	.object({
		id: z.string(),
		date: z.string(),
		season: z
			.object({
				year: z.number().int(),
				type: z.number().int(),
				slug: z.string(),
			})
			.passthrough(),
		competitions: z.array(competitionSchema).min(1),
	})
	.passthrough();

export const espnScoreboardSchema = z
	.object({
		leagues: z
			.array(
				z
					.object({
						season: z.object({ year: z.number().int() }).passthrough(),
					})
					.passthrough(),
			)
			.min(1),
		events: z.array(eventSchema),
	})
	.passthrough();
export type EspnScoreboard = z.infer<typeof espnScoreboardSchema>;

const standingsEntrySchema = z
	.object({
		team: z.object({ id: z.string(), displayName: z.string() }).passthrough(),
		stats: z.array(
			z
				.object({ name: z.string(), value: z.number().optional() })
				.passthrough(),
		),
	})
	.passthrough();

export const espnStandingsSchema = z
	.object({
		children: z
			.array(
				z
					.object({
						name: z.string(),
						standings: z
							.object({
								seasonType: z.number().int().optional(),
								/** Temporada de la tabla (la usa el backfill de totales para validar el anio). */
								season: z.number().int().optional(),
								entries: z.array(standingsEntrySchema),
							})
							.passthrough(),
					})
					.passthrough(),
			)
			.min(1),
	})
	.passthrough();
export type EspnStandings = z.infer<typeof espnStandingsSchema>;

/** Claves de primer nivel que conocemos por objeto (el resto genera warning). */
export const KNOWN_KEYS = {
	root: ["leagues", "events", "provider"],
	event: [
		"id",
		"uid",
		"date",
		"name",
		"shortName",
		"season",
		"competitions",
		"status",
		"venue",
		"links",
	],
	competition: [
		"id",
		"uid",
		"date",
		"startDate",
		"attendance",
		"timeValid",
		"recent",
		"status",
		"venue",
		"format",
		"altGameNote",
		"group",
		"notes",
		"geoBroadcasts",
		"broadcasts",
		"broadcast",
		"competitors",
		"details",
		"odds",
		"wasSuspended",
		"playByPlayAvailable",
		"playByPlayAthletes",
		"tickets",
		"headlines",
		"series",
		"leg",
		"conferenceCompetition",
		"neutralSite",
		"type",
	],
	competitor: [
		"id",
		"uid",
		"type",
		"order",
		"homeAway",
		"winner",
		"form",
		"score",
		"records",
		"team",
		"statistics",
		"shootoutScore",
		"advance",
		"aggregateScore",
		"leaders",
		"linescores",
	],
} as const;

export function findUnknownKeys(
	obj: unknown,
	known: readonly string[],
	path: string,
): string[] {
	if (!obj || typeof obj !== "object") return [];
	return Object.keys(obj)
		.filter((k) => !known.includes(k))
		.map((k) => `${path}.${k}`);
}
