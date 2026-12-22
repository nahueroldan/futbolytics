import { AR_COPA_ARGENTINA } from "./ar-copa-argentina";
import { AR_LIGA_PROFESIONAL } from "./ar-liga-profesional";
import { AR_PRIMERA_B } from "./ar-primera-b";
import { AR_PRIMERA_NACIONAL } from "./ar-primera-nacional";
import { AR_SUPERCOPA_ARGENTINA } from "./ar-supercopa-argentina";
import { AR_TROFEO_DE_CAMPEONES } from "./ar-trofeo-de-campeones";
import { CONMEBOL_LIBERTADORES } from "./conmebol-libertadores";
import type { CompetitionProfile } from "./types";

export type {
	CompetitionProfile,
	EspnPhaseMapping,
	InvariantParams,
	KnockoutPhaseParams,
	RulesRequirements,
} from "./types";
export {
	AR_COPA_ARGENTINA,
	AR_LIGA_PROFESIONAL,
	AR_PRIMERA_B,
	AR_PRIMERA_NACIONAL,
	AR_SUPERCOPA_ARGENTINA,
	AR_TROFEO_DE_CAMPEONES,
	CONMEBOL_LIBERTADORES,
};

/** Todos los perfiles conocidos. Una competencia nueva se agrega aca. */
export const PROFILES: readonly CompetitionProfile[] = [
	AR_LIGA_PROFESIONAL,
	CONMEBOL_LIBERTADORES,
	// Competencias argentinas de ESPN: solo datos, deshabilitadas (sin publicar).
	AR_PRIMERA_NACIONAL,
	AR_PRIMERA_B,
	AR_COPA_ARGENTINA,
	AR_SUPERCOPA_ARGENTINA,
	AR_TROFEO_DE_CAMPEONES,
];

/** Perfil por clave del catalogo ("ar/liga-profesional"), o null. */
export function getProfile(key: string): CompetitionProfile | null {
	return PROFILES.find((p) => p.key === key) ?? null;
}

/** Perfiles que recorre el job programado (sin `--competition`). */
export function enabledProfiles(): CompetitionProfile[] {
	return PROFILES.filter((p) => p.enabled);
}
