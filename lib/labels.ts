import type { PlayoffStage } from "@/lib/analytics/matches";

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
