import { z } from "zod";

/**
 * Schema tolerante del `summary?event=` de ESPN (no oficial; ~400 KB, de lo que
 * usamos solo `header` y `rosters`). Todo es opcional salvo lo que hace
 * identificable a un jugador: el `athlete.id`. Los campos que no usamos (links,
 * imagenes, odds, comentarios...) se descartan a proposito.
 */
const id = z.union([z.string(), z.number()]).transform(String);
const text = z.string().nullish();

const play = z.object({
	clock: z.object({ displayValue: text }).nullish(),
	substitution: z.boolean().nullish(),
	redCard: z.boolean().nullish(),
});

export const espnLineupPlayerSchema = z.object({
	starter: z.boolean().nullish(),
	jersey: z.union([z.string(), z.number()]).nullish(),
	athlete: z.object({
		id: id.pipe(z.string().min(1)),
		fullName: text,
		displayName: text,
		shortName: text,
	}),
	/** Los suplentes sin usar a veces vienen sin posicion. */
	position: z.object({ abbreviation: text }).nullish(),
	subbedIn: z.boolean().nullish(),
	subbedOut: z.boolean().nullish(),
	/** "1".."11" para titulares; "0", vacio o ausente para suplentes. */
	formationPlace: z.union([z.string(), z.number()]).nullish(),
	stats: z
		.array(
			z.object({
				name: z.string(),
				value: z.union([z.number(), z.string()]).nullish(),
			}),
		)
		.nullish(),
	plays: z.array(play).nullish(),
});
export type EspnLineupPlayer = z.infer<typeof espnLineupPlayerSchema>;

/** Plantel de un equipo en el partido; los jugadores se validan uno por uno. */
export const espnLineupTeamSchema = z.object({
	team: z.object({ id }).nullish(),
	homeAway: text,
	formation: text,
	roster: z.array(z.unknown()).nullish(),
});
export type EspnLineupTeam = z.infer<typeof espnLineupTeamSchema>;

export const espnSummarySchema = z.object({
	header: z
		.object({
			id: id.nullish(),
			competitions: z
				.array(
					z.object({
						status: z
							.object({
								type: z
									.object({ name: text, completed: z.boolean().nullish() })
									.nullish(),
							})
							.nullish(),
					}),
				)
				.nullish(),
		})
		.nullish(),
	/** Se valida cada equipo por separado en `normalizeLineups`. */
	rosters: z.array(z.unknown()).nullish(),
});
export type EspnSummary = z.infer<typeof espnSummarySchema>;
