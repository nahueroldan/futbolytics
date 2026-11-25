// biome-ignore-all lint/a11y/noNoninteractiveTabindex: region con scroll horizontal, accesible por teclado
"use client";

import { Check, Star, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type {
	Bracket,
	BracketNode,
	BracketRound,
} from "@/lib/analytics/bracket";
import type { Match, TeamRef } from "@/lib/data/types";
import { formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import { stageLabel } from "@/lib/labels";
import { useFavorite } from "@/lib/use-favorite";
import { cn } from "@/lib/utils";
import { TeamBadge } from "./team-badge";

type Node = BracketNode<Match>;

function TeamRow({
	team,
	score,
	state,
	isFinal,
}: {
	team: TeamRef;
	score: number | null;
	/** winner / loser / open (sin definir) */
	state: "winner" | "loser" | "open";
	isFinal: boolean;
}) {
	const t = useTranslations("Bracket");
	return (
		<li
			className={cn(
				"br-team",
				state === "winner" && "br-team-win",
				state === "loser" && "br-team-out",
			)}
		>
			<Link
				href={`/equipos/${team.slug}`}
				title={team.name}
				className="flex min-h-11 min-w-0 flex-1 items-center gap-2 hover:underline"
			>
				<TeamBadge
					slug={team.slug}
					name={team.name}
					shortCode={team.shortCode}
					size="sm"
				/>
				<span className="truncate">{team.name}</span>
				{state === "winner" ? (
					<>
						{isFinal ? (
							<Trophy aria-hidden="true" className="size-4 shrink-0" />
						) : (
							<Check aria-hidden="true" className="size-4 shrink-0" />
						)}
						<span className="sr-only">
							({isFinal ? t("champion") : t("advanced")})
						</span>
					</>
				) : null}
				{state === "loser" ? (
					<span className="sr-only">({t("eliminated")})</span>
				) : null}
			</Link>
			<span className="num w-6 shrink-0 text-center text-base">
				{score ?? "–"}
			</span>
		</li>
	);
}

function Card({ node, isFinal }: { node: Node; isFinal: boolean }) {
	const t = useTranslations("Bracket");
	const tc = useTranslations("Common");
	const tFav = useTranslations("Favorite");
	const locale = useLocale();
	const [favorite] = useFavorite();
	const m = node.match;

	if (!m) {
		return (
			<article className="br-card br-card-tbc" aria-label={t("tbcMatch")}>
				<p className="br-meta">{t("tbcMatch")}</p>
				<ul>
					{[0, 1].map((i) => (
						<li key={i} className="br-team text-muted">
							<span className="flex min-h-11 flex-1 items-center gap-2">
								<span aria-hidden="true" className="br-ghost" />
								{t("tbc")}
							</span>
							<span aria-hidden="true" className="w-6 text-center">
								–
							</span>
						</li>
					))}
				</ul>
			</article>
		);
	}

	const played = m.status === "finished" && m.homeScore !== null;
	const adv = node.advance;
	const stateOf = (id: string): "winner" | "loser" | "open" =>
		adv.teamId === null ? "open" : adv.teamId === id ? "winner" : "loser";
	const isFav =
		favorite !== null && (m.home.slug === favorite || m.away.slug === favorite);
	const live = m.status !== "scheduled" && m.status !== "finished";

	return (
		<article
			className={cn("br-card", isFav && "match-fav")}
			aria-label={t("matchAria", { home: m.home.name, away: m.away.name })}
		>
			<p className="br-meta">
				<time dateTime={m.date} className="num font-medium text-ink">
					{formatShortDay(m.date, locale)}
				</time>
				<span className="num">{formatTime(m.date, locale)}</span>
				{live ? (
					<span className="font-semibold">{tc(`status.${m.status}`)}</span>
				) : null}
				{isFav ? (
					<span className="flex items-center gap-1 font-semibold text-fav">
						<Star aria-hidden="true" className="size-3 fill-fav" />
						{tFav("matchBadge")}
					</span>
				) : null}
			</p>
			<ul>
				<TeamRow
					team={m.home}
					score={played ? m.homeScore : null}
					state={stateOf(m.homeId)}
					isFinal={isFinal}
				/>
				<TeamRow
					team={m.away}
					score={played ? m.awayScore : null}
					state={stateOf(m.awayId)}
					isFinal={isFinal}
				/>
			</ul>
			{adv.basis === "appearance" ? (
				<p className="br-note">{t("penalties")}</p>
			) : adv.basis === "unconfirmed" ? (
				<p className="br-note br-note-warn">{t("unconfirmed")}</p>
			) : null}
		</article>
	);
}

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
			<h2 className="display mb-3 text-2xl">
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
						)}
					>
						<Card node={n} isFinal={isFinal} />
					</li>
				))}
			</ol>
		</li>
	);
}

/**
 * Cuadro de eliminatorias. En movil, una columna por ronda con scroll
 * horizontal; en escritorio, el arbol con conectores solo donde la conexion es
 * cierta (`feeds` / `hasSources`).
 */
export function BracketView({
	bracket,
	label,
}: {
	bracket: Bracket<Match>;
	label: string;
}) {
	const t = useTranslations("Bracket");
	return (
		<div>
			<p className="mb-2 text-sm text-muted lg:hidden">{t("scrollHint")}</p>
			<section aria-label={label} tabIndex={0} className="bracket">
				<ol className="bracket-rounds">
					{bracket.rounds.map((r, i) => (
						<Round
							key={r.round}
							round={r}
							isFinal={i === bracket.rounds.length - 1}
						/>
					))}
				</ol>
			</section>
		</div>
	);
}
