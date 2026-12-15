// biome-ignore-all lint/a11y/noNoninteractiveTabindex: region con scroll horizontal, accesible por teclado
import { ArrowRight, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PlayoffProgress } from "@/lib/analytics/playoff-progress";
import { compHref, DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import type { Match } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { stageLabel } from "@/lib/labels";
import type { Tournament } from "@/lib/tournaments";
import { cn } from "@/lib/utils";
import { BracketTie } from "./bracket-tie";

/**
 * Llaves en la home mientras hay playoffs en curso: progreso de rondas y los
 * cruces de la ronda actual. El avance sale de `decideAdvance` (ya aplicado por
 * `buildBracket`); aca solo se muestra.
 */
export function HomeBracket({
	progress,
	tournament,
	label,
	compKey = DEFAULT_COMPETITION_KEY,
}: {
	progress: PlayoffProgress<Match>;
	/** Torneo de la liga (Apertura/Clausura); una copa no lo lleva y pasa `label`. */
	tournament?: Tournament;
	/** Nombre mostrado en el titulo en lugar del torneo (p. ej. el de la copa). */
	label?: string;
	compKey?: string;
}) {
	const t = useTranslations("Home");
	const tb = useTranslations("Bracket");
	const tStage = useTranslations("Stage");
	const isFinal = progress.current.stage === "final";
	const title = t("bracketTitle", {
		round: t(`bracketRound.${progress.current.stage}`),
		torneo: label ?? (tournament ? tb(tournament) : ""),
	});

	return (
		<section aria-labelledby="llaves-home" className="min-w-0 space-y-4">
			<div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
				<h2 id="llaves-home" className="display t-h2">
					{title}
				</h2>
				<Link
					href={compHref(compKey, "llaves", tournament)}
					className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline"
				>
					{t("fullBracket")}
					<ArrowRight aria-hidden="true" className="size-4" />
				</Link>
			</div>
			<ol className="hb-steps" aria-label={t("bracketProgress")}>
				{progress.rounds.map((r) => (
					<li
						key={r.round}
						aria-current={r.state === "current" ? "step" : undefined}
						className={cn(
							"hb-step font-card-mono",
							r.state === "done" && "hb-step-done",
							r.state === "current" && "hb-step-current",
						)}
					>
						{r.state === "done" ? (
							<Check aria-hidden="true" className="size-3.5" />
						) : null}
						{stageLabel(tStage, r.stage)}
						{r.state === "done" ? (
							<span className="sr-only">({t("roundDone")})</span>
						) : null}
					</li>
				))}
			</ol>
			<div>
				<p className="sr-only lg:hidden">{tb("scrollHint")}</p>
				<ul tabIndex={0} aria-label={title} className="hb-track">
					{progress.nodes.map((n) => (
						<li key={n.key} className="hb-slot">
							<BracketTie node={n} isFinal={isFinal} />
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
