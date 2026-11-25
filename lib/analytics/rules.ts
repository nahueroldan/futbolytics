import { z } from "zod";

/**
 * Schema del JSONB `season_rules.rules`. Describe el reglamento de una
 * temporada; el contenido real lo carga un seed verificado con fuente.
 */
export const seasonRulesSchema = z.object({
	points: z.object({
		win: z.number().int().nonnegative(),
		draw: z.number().int().nonnegative(),
	}),
	/** Criterios de desempate en orden de aplicacion. */
	tiebreak: z.array(z.string().min(1)).min(1),
	relegation: z.object({
		/** Cantidad de temporadas que entran en el promedio. */
		promedio_seasons: z.number().int().positive(),
		by_promedio: z.number().int().nonnegative(),
		by_annual: z.number().int().nonnegative(),
		/** Que pasa si un equipo cae por ambas vias. */
		overlap: z.string().min(1),
		/** Como se desempata el descenso por promedio. */
		tie: z.string().min(1),
	}),
	playoffs: z.object({
		/** Clasificados por grupo/zona a los playoffs. */
		per_group: z.number().int().nonnegative(),
	}),
});

export type SeasonRules = z.infer<typeof seasonRulesSchema>;

export function parseSeasonRules(input: unknown): SeasonRules {
	return seasonRulesSchema.parse(input);
}
