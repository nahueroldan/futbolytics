// biome-ignore-all lint/a11y/noNoninteractiveTabindex: region con scroll horizontal, accesible por teclado
"use client";

import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import type { Bracket, BracketRound } from "@/lib/analytics/bracket";
import type { Match } from "@/lib/data/types";
import { stageLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { BannerCard } from "./banner-card";
import { BracketTie } from "./bracket-tie";

function Round({
	round,
	isFinal,
}: {
	round: BracketRound<Match>;
	isFinal: boolean;
}) {
	const tStage = useTranslations("Stage");
	return (
		<li className="bracket-round">
			<h2 className="round-tab font-card-mono">
				{stageLabel(tStage, round.stage)}
			</h2>
			<ol className="bracket-slots">
				{round.nodes.map((n) => (
					<li
						key={n.key}
						className={cn(
							"bracket-slot",
							n.feeds && `feeds-${n.feeds}`,
							n.hasSources && "has-sources",
							isFinal && n.match && n.advance.teamId && "to-champion",
						)}
					>
						<BracketTie node={n} isFinal={isFinal} />
					</li>
				))}
			</ol>
		</li>
	);
}

/** Campeon al final del cuadro: banner con el estilo del inicio (sin confeti). */
function Champion({ bracket }: { bracket: Bracket<Match> }) {
	const t = useTranslations("Bracket");
	const final = bracket.rounds.at(-1)?.nodes[0];
	const m = final?.match;
	const winnerId = final?.advance.teamId;
	if (!m || !winnerId) return null;
	const team = winnerId === m.homeId ? m.home : m.away;
	const rival = winnerId === m.homeId ? m.away : m.home;
	const [gf, gc] =
		winnerId === m.homeId
			? [m.homeScore, m.awayScore]
			: [m.awayScore, m.homeScore];
	return (
		<li className="bracket-round bracket-champ">
			<ol className="bracket-slots">
				<li className="bracket-slot has-sources">
					<BannerCard
						variant="hero"
						title={t("champion")}
						titleId="bracket-champion"
						icon={<Trophy />}
						team={team}
						champion
						detail={
							gf !== null && gc !== null
								? t("championFinal", { gf, gc, rival: rival.name })
								: undefined
						}
					/>
				</li>
			</ol>
		</li>
	);
}

/**
 * Cuadro de eliminatorias. En movil, una columna por ronda con scroll
 * horizontal; en escritorio, el arbol con conectores solo donde la conexion es
 * cierta (`feeds` / `hasSources`) y el campeon al final.
 */
export function BracketView({
	bracket,
	label,
}: {
	bracket: Bracket<Match>;
	label: string;
}) {
	const t = useTranslations("Bracket");
	const final = bracket.rounds.at(-1)?.nodes[0];
	const hasChampion = Boolean(final?.match && final.advance.teamId);
	const cols = bracket.rounds.length + (hasChampion ? 1 : 0);
	return (
		<div>
			<p className="mb-2 text-sm text-muted lg:hidden">{t("scrollHint")}</p>
			<section aria-label={label} tabIndex={0} className="bracket">
				<ol
					className="bracket-rounds"
					style={{ "--br-cols": cols } as CSSProperties}
				>
					{bracket.rounds.map((r, i) => (
						<Round
							key={r.round}
							round={r}
							isFinal={i === bracket.rounds.length - 1}
						/>
					))}
					{hasChampion ? <Champion bracket={bracket} /> : null}
				</ol>
			</section>
		</div>
	);
}
