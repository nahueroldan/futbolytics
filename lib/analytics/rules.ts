import { z } from "zod";

/**
 * Schema del JSONB `season_rules.rules`. Describe el reglamento de una
 * temporada; el contenido real lo carga un seed verificado con fuente.
 */
const relegationSchema = z.object({
	/** Cantidad de temporadas que entran en el promedio. */
	promedio_seasons: z.number().int().positive(),
	by_promedio: z.number().int().nonnegative(),
	by_annual: z.number().int().nonnegative(),
	/** Que pasa si un equipo cae por ambas vias. */
	overlap: z.string().min(1),
	/** Como se desempata el descenso por promedio. */
	tie: z.string().min(1),
});

const playoffsSchema = z.object({
	/** Clasificados por grupo/zona a los playoffs. */
	per_group: z.number().int().nonnegative(),
});

const baseRules = z.object({
	points: z.object({
		win: z.number().int().nonnegative(),
		draw: z.number().int().nonnegative(),
	}),
	/** Criterios de desempate en orden de aplicacion. */
	tiebreak: z.array(z.string().min(1)).min(1),
});

/** Reglamento completo (Liga Profesional): descenso y playoffs obligatorios. */
export const seasonRulesSchema = baseRules.extend({
	relegation: relegationSchema,
	playoffs: playoffsSchema,
});

export type SeasonRules = z.infer<typeof seasonRulesSchema>;

/** Que secciones exige una competencia (viene de su perfil del pipeline). */
export interface RulesRequirements {
	relegation: boolean;
	playoffs: boolean;
}

export type SeasonRulesLoose = z.infer<typeof baseRules> & {
	relegation?: SeasonRules["relegation"];
	playoffs?: SeasonRules["playoffs"];
};

/** Schema segun lo que exige la competencia; una seccion no exigida es opcional. */
export function seasonRulesSchemaFor(req: RulesRequirements) {
	return baseRules.extend({
		relegation: req.relegation ? relegationSchema : relegationSchema.optional(),
		playoffs: req.playoffs ? playoffsSchema : playoffsSchema.optional(),
	});
}

export function parseSeasonRules(input: unknown): SeasonRules;
export function parseSeasonRules(
	input: unknown,
	req: RulesRequirements,
): SeasonRulesLoose;
export function parseSeasonRules(
	input: unknown,
	req?: RulesRequirements,
): SeasonRulesLoose {
	return req
		? seasonRulesSchemaFor(req).parse(input)
		: seasonRulesSchema.parse(input);
}
