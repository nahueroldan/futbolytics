// biome-ignore-all lint/a11y/noNoninteractiveTabindex: region con scroll horizontal, accesible por teclado
import { ArrowRight, Check, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { BracketNode } from "@/lib/analytics/bracket";
import type { PlayoffProgress } from "@/lib/analytics/playoff-progress";
import type { Match, TeamRef } from "@/lib/data/types";
import { formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import { stageLabel } from "@/lib/labels";
import type { Tournament } from "@/lib/tournaments";
import { cn } from "@/lib/utils";
import { TeamBadge } from "./team-badge";

type Node = BracketNode<Match>;

function Team({
	team,
	state,
	isFinal,
}: {
	team: TeamRef;
	state: "winner" | "loser" | "open";
	isFinal: boolean;
}) {
	const t = useTranslations("Bracket");
	return (
		<Link
			href={`/equipos/${team.slug}`}
			className={cn(
				"hb-team",
				state === "winner" && "hb-team-won",
				state === "loser" && "hb-team-out",
			)}
		>
			<TeamBadge
				slug={team.slug}
				name={team.name}
				shortCode={team.shortCode}
				size="xl"
			/>
			<span className="inline-flex max-w-full items-center justify-center gap-1">
				{state === "winner" ? (
					isFinal ? (
						<Trophy aria-hidden="true" className="size-3.5 shrink-0 text-win" />
					) : (
						<Check aria-hidden="true" className="size-3.5 shrink-0 text-win" />
					)
				) : null}
				<span>{team.name}</span>
				{state === "winner" ? (
					<span className="sr-only">
						({isFinal ? t("champion") : t("advanced")})
					</span>
				) : null}
				{state === "loser" ? (
					<span className="sr-only">({t("eliminated")})</span>
				) : null}
			</span>
		</Link>
	);
}

function Card({ node, isFinal }: { node: Node; isFinal: boolean }) {
	const t = useTranslations("Bracket");
	const th = useTranslations("Home");
	const tc = useTranslations("Common");
	const locale = useLocale();
	const m = node.match;

	if (!m) {
		return (
			<li className="hb-card hb-card-tbc" aria-label={t("tbcMatch")}>
				<p className="hb-meta">{t("tbcMatch")}</p>
				<div className="hb-row">
					{[0, 1].map((i) => (
						<span key={i} className="hb-team text-muted">
							<span aria-hidden="true" className="hb-ghost" />
							<span>{t("tbc")}</span>
						</span>
					))}
				</div>
			</li>
		);
	}

	const played = m.status === "finished" && m.homeScore !== null;
	const adv = node.advance;
	const stateOf = (id: string): "winner" | "loser" | "open" =>
		adv.teamId === null ? "open" : adv.teamId === id ? "winner" : "loser";
	const live = m.status !== "scheduled" && m.status !== "finished";

	return (
		<li
			className="hb-card"
			aria-label={t("matchAria", { home: m.home.name, away: m.away.name })}
		>
			<p className="hb-meta">
				{played ? (
					<>
						<time dateTime={m.date} className="num">
							{formatShortDay(m.date, locale)}
						</time>
						{" · "}
						{tc("finalShort")}
					</>
				) : (
					<>
						<time dateTime={m.date} className="num font-medium text-ink">
							{formatShortDay(m.date, locale)} {formatTime(m.date, locale)}
						</time>
						{live ? <span> · {tc(`status.${m.status}`)}</span> : null}
					</>
				)}
			</p>
			<div className="hb-row">
				<Team team={m.home} state={stateOf(m.homeId)} isFinal={isFinal} />
				{played ? (
					<p className="hb-score num">
						<span className="sr-only">
							{th("bracketScoreAria", {
								hs: m.homeScore as number,
								as: m.awayScore as number,
							})}
						</span>
						<span aria-hidden="true">
							{m.homeScore} - {m.awayScore}
						</span>
					</p>
				) : (
					<span className="hb-vs" aria-hidden="true">
						vs
					</span>
				)}
				<Team team={m.away} state={stateOf(m.awayId)} isFinal={isFinal} />
			</div>
			{adv.basis === "appearance" ? (
				<p className="hb-note">{t("penalties")}</p>
			) : adv.basis === "unconfirmed" ? (
				<p className="hb-note">{t("unconfirmed")}</p>
			) : null}
		</li>
	);
}

/**
 * Llaves en la home mientras hay playoffs en curso: progreso de rondas y los
 * cruces de la ronda actual. El avance sale de `decideAdvance` (ya aplicado por
 * `buildBracket`); aca solo se muestra.
 */
export function HomeBracket({
	progress,
	tournament,
}: {
	progress: PlayoffProgress<Match>;
	tournament: Tournament;
}) {
	const t = useTranslations("Home");
	const tb = useTranslations("Bracket");
	const tStage = useTranslations("Stage");
	const isFinal = progress.current.stage === "final";
	const title = t("bracketTitle", {
		round: t(`bracketRound.${progress.current.stage}`),
		torneo: tb(tournament),
	});

	return (
		<section aria-labelledby="llaves-home" className="min-w-0 space-y-4">
			<div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
				<h2 id="llaves-home" className="display t-h2">
					{title}
				</h2>
				<Link
					href={`/llaves/${tournament}`}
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
							"hb-step",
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
						<Card key={n.key} node={n} isFinal={isFinal} />
					))}
				</ul>
			</div>
		</section>
	);
}
