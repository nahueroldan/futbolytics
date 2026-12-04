import { z } from "zod";

/**
 * Schema del roster de ESPN (`/teams/{id}/roster`, no oficial). Solo se exigen
 * `id` y `fullName` del jugador; jersey, dateOfBirth, height, weight, posicion y
 * nacionalidad son opcionales (ESPN los omite o los manda vacios). Las claves que
 * no usamos (headshot, injuries, statistics, links...) se descartan a proposito:
 * las `statistics` del roster son de la fase actual, no de la temporada.
 */
const id = z.union([z.string(), z.number()]).transform(String);
const text = z.string().nullish();

export const espnRosterAthleteSchema = z.object({
	id: id.pipe(z.string().min(1)),
	fullName: z.string().trim().min(1),
	shortName: text,
	jersey: z.union([z.string(), z.number()]).nullish(),
	dateOfBirth: text,
	/** Pulgadas. */
	height: z.number().nullish(),
	/** Libras. */
	weight: z.number().nullish(),
	position: z.object({ abbreviation: text, name: text }).nullish(),
	citizenshipCountry: z.object({ abbreviation: text }).nullish(),
});
export type EspnRosterAthlete = z.infer<typeof espnRosterAthleteSchema>;

/**
 * Respuesta completa. Los atletas se validan UNO POR UNO en `normalizeRoster`
 * (aca van como `unknown`) para poder contar y reportar cada uno invalido.
 */
export const espnRosterResponseSchema = z.object({
	team: z.object({ id }).nullish(),
	athletes: z.array(z.unknown()),
});
export type EspnRosterResponse = z.infer<typeof espnRosterResponseSchema>;
