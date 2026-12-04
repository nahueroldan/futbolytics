"use client";

import { Check, Star, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import type { BracketNode } from "@/lib/analytics/bracket";
import type { Match, TeamRef } from "@/lib/data/types";
import { formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import { getTeamColors } from "@/lib/teams";
import { barPaint } from "@/lib/ui/pattern-paint";
import { useFavorite } from "@/lib/use-favorite";
import { cn } from "@/lib/utils";
import { TeamBadge } from "./team-badge";

type Node = BracketNode<Match>;
type TeamState = "winner" | "loser" | "open";

function TieTeam({
	team,
	score,
	pens,
	state,
	isFinal,
}: {
	team: TeamRef;
	score: number | null;
	/** Penales del equipo, solo si el partido se definio por penales. */
	pens?: number | null;
	state: TeamState;
	isFinal: boolean;
}) {
	const t = useTranslations("Bracket");
	const vars = {
		"--tie-paint": barPaint(getTeamColors(team.slug).colors),
	} as CSSProperties;
	return (
		<li
			className={cn(
				"tie-team",
				state === "winner" && "is-win",
				state === "loser" && "is-out",
			)}
			style={vars}
		>
			<span aria-hidden="true" className="tie-bar" />
			<Link
				href={`/equipos/${team.slug}`}
				title={team.name}
				className="tie-link"
			>
				<TeamBadge
					slug={team.slug}
					name={team.name}
					shortCode={team.shortCode}
					size="sm"
				/>
				<span className="tie-name">
					<span className="tie-name-text">{team.name}</span>
					{state === "winner" ? (
						<span className="tie-adv font-card-mono">
							{isFinal ? (
								<Trophy aria-hidden="true" className="size-3 shrink-0" />
							) : (
								<Check aria-hidden="true" className="size-3 shrink-0" />
							)}
							{isFinal ? t("champion") : t("advanced")}
						</span>
					) : null}
					{state === "loser" ? (
						<span className="sr-only">({t("eliminated")})</span>
					) : null}
				</span>
			</Link>
			<span className="tie-score font-card-display">
				{score ?? "–"}
				{pens != null ? (
					<>
						<span aria-hidden="true" className="tie-pens font-card-mono">
							({pens})
						</span>
						<span className="sr-only">{t("pensAria", { n: pens })}</span>
					</>
				) : null}
			</span>
		</li>
	);
}

/**
 * Cruce de eliminatoria como carta compacta (mismo lenguaje que el versus):
 * marco oscuro fino, placa #1a1a1a con fecha en mono, una barra con los colores
 * de cada club, escudo 2D y marcador en Anton. El que avanza lleva tilde y la
 * palabra "Avanzo" (no solo color); el eliminado va atenuado y tachado. Sin
 * partido cargado: "A confirmar" con borde punteado.
 */
export function BracketTie({
	node,
	isFinal,
}: {
	node: Node;
	isFinal: boolean;
}) {
	const t = useTranslations("Bracket");
	const tc = useTranslations("Common");
	const tFav = useTranslations("Favorite");
	const locale = useLocale();
	const [favorite] = useFavorite();
	const m = node.match;

	if (!m) {
		return (
			<article className="tie tie-tbc" aria-label={t("tbcMatch")}>
				<p className="tie-meta font-card-mono">{t("tbcMatch")}</p>
				<ul className="tie-teams">
					{[0, 1].map((i) => (
						<li key={i} className="tie-team">
							<span aria-hidden="true" className="tie-bar" />
							<span className="tie-link">
								<span aria-hidden="true" className="tie-ghost" />
								<span className="tie-name">
									<span className="tie-name-text">{t("tbc")}</span>
								</span>
							</span>
							<span aria-hidden="true" className="tie-score font-card-display">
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
	const stateOf = (id: string): TeamState =>
		adv.teamId === null ? "open" : adv.teamId === id ? "winner" : "loser";
	const isFav =
		favorite !== null && (m.home.slug === favorite || m.away.slug === favorite);
	const live = m.status !== "scheduled" && m.status !== "finished";

	return (
		<article
			className="tie"
			data-favorite={isFav ? "true" : undefined}
			aria-label={t("matchAria", { home: m.home.name, away: m.away.name })}
		>
			<p className="tie-meta font-card-mono">
				<time dateTime={m.date} className="tie-date">
					{formatShortDay(m.date, locale)}
				</time>
				<span className="tie-time">{formatTime(m.date, locale)}</span>
				{live ? (
					<span className="tie-live">{tc(`status.${m.status}`)}</span>
				) : null}
				{isFav ? (
					<span className="tie-live inline-flex items-center gap-1">
						<Star aria-hidden="true" className="size-3 fill-current" />
						{tFav("matchBadge")}
					</span>
				) : null}
			</p>
			<ul className="tie-teams">
				<TieTeam
					team={m.home}
					score={played ? m.homeScore : null}
					pens={played ? m.homePenalties : null}
					state={stateOf(m.homeId)}
					isFinal={isFinal}
				/>
				<TieTeam
					team={m.away}
					score={played ? m.awayScore : null}
					pens={played ? m.awayPenalties : null}
					state={stateOf(m.awayId)}
					isFinal={isFinal}
				/>
			</ul>
			{node.tie?.aggregate ? (
				<p className="tie-note font-card-mono">
					{t("aggregate", {
						h: node.tie.aggregate[m.homeId] ?? 0,
						a: node.tie.aggregate[m.awayId] ?? 0,
					})}
					{adv.basis === "penalties"
						? ` · ${t("penScore", { hp: m.homePenalties ?? 0, ap: m.awayPenalties ?? 0 })}`
						: ""}
				</p>
			) : adv.basis === "penalties" ? (
				<p className="tie-note font-card-mono">
					{t("penScore", {
						hp: m.homePenalties ?? 0,
						ap: m.awayPenalties ?? 0,
					})}
				</p>
			) : adv.basis === "appearance" ? (
				<p className="tie-note font-card-mono">{t("penalties")}</p>
			) : adv.basis === "unconfirmed" ? (
				<p className="tie-note tie-note-warn font-card-mono">
					{t("unconfirmed")}
				</p>
			) : null}
		</article>
	);
}
