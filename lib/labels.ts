import {
	type MatchStage,
	matchStage,
	type PlayoffStage,
} from "@/lib/analytics/matches";
import { getCompetitionByKey } from "@/lib/competitions";

type Translator = {
	(key: string): string;
	has: (key: string) => boolean;
};

/** Nombre de una fase traducido; si no hay traduccion, el de la base. */
export function phaseLabel(t: Translator, slug: string, fallback: string) {
	return t.has(slug) ? t(slug) : fallback;
}

export function stageLabel(t: Translator, stage: PlayoffStage | null) {
	return stage ? t(stage) : "";
}

type ValuesTranslator = (
	key: string,
	values?: Record<string, string | number>,
) => string;

/**
 * Etiqueta corta de un partido en listas y tarjetas: la instancia ("Octavos",
 * "Fase previa 2", "Final") o "Fecha N" en fases de zonas; los cruces de ida y
 * vuelta suman " · Ida" / " · Vuelta". Sin `leg` (LPF) queda como siempre.
 */
export function matchTag(
	tStage: ValuesTranslator,
	tFix: ValuesTranslator,
	m: {
		phaseSlug: string;
		phaseKind: string;
		round: number;
		leg?: number | null;
		/** Clave de la competencia: aplica sus `stageOffsets` a la etapa. */
		competitionKey?: string | null;
	},
): string {
	const stage: MatchStage = matchStage(
		m.phaseSlug,
		m.phaseKind,
		m.round,
		getCompetitionByKey(m.competitionKey)?.stageOffsets,
	);
	const base = stage
		? tStage(stage.key, "n" in stage ? { n: stage.n } : undefined)
		: tFix("round", { n: m.round });
	return m.phaseKind === "playoff" && (m.leg === 1 || m.leg === 2)
		? `${base} · ${tStage(m.leg === 1 ? "leg1" : "leg2")}`
		: base;
}
