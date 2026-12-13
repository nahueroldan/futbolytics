import { AR_LIGA_PROFESIONAL } from "./ar-liga-profesional";
import { CONMEBOL_LIBERTADORES } from "./conmebol-libertadores";
import type { CompetitionProfile } from "./types";

export type {
	CompetitionProfile,
	EspnPhaseMapping,
	InvariantParams,
	KnockoutPhaseParams,
	RulesRequirements,
} from "./types";
export { AR_LIGA_PROFESIONAL, CONMEBOL_LIBERTADORES };

/** Todos los perfiles conocidos. Una competencia nueva se agrega aca. */
export const PROFILES: readonly CompetitionProfile[] = [
	AR_LIGA_PROFESIONAL,
	CONMEBOL_LIBERTADORES,
];

/** Perfil por clave del catalogo ("ar/liga-profesional"), o null. */
export function getProfile(key: string): CompetitionProfile | null {
	return PROFILES.find((p) => p.key === key) ?? null;
}

/** Perfiles que recorre el job programado (sin `--competition`). */
export function enabledProfiles(): CompetitionProfile[] {
	return PROFILES.filter((p) => p.enabled);
}
