"use client";

import { Check, ChevronDown, CircleDot, Goal, Star, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import type { Match, MatchEvent } from "@/lib/data/types";
import { formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import {
	detailRows,
	detailState,
	minuteLabel,
	winnerSide,
} from "@/lib/ui/result-card";
import { useFavorite } from "@/lib/use-favorite";
import { cn } from "@/lib/utils";
import { IconButton } from "./icon-button";
import { TeamBadge } from "./team-badge";

type Team = Match["home"];

function TeamBlock({
	team,
	side,
	won,
}: {
	team: Team;
	side: "home" | "away";
	won: boolean;
}) {
	const t = useTranslations("ResultCard");
	return (
		<Link
			href={`/equipos/${team.slug}`}
			className={cn(
				"rcard-team",
				side === "away" && "rcard-team-away",
				won && "rcard-team-won",
			)}
		>
			<span className="rcard-crest">
				<TeamBadge
					slug={team.slug}
					name={team.name}
					shortCode={team.shortCode}
					size="xl"
				/>
				{won ? (
					<span aria-hidden="true" className="rcard-won">
						<Check className="size-3.5" strokeWidth={3} />
					</span>
				) : null}
			</span>
			<span className="rcard-name">
				<span>{team.name}</span>
				{won ? <span className="sr-only">({t("won")})</span> : null}
			</span>
		</Link>
	);
}

function EventIcon({ type }: { type: MatchEvent["type"] }) {
	const t = useTranslations("ResultCard");
	if (type === "yellow_card" || type === "red_card") {
		const label = t(`event.${type}`);
		return (
			<span
				role="img"
				aria-label={label}
				className={cn(
					"rcard-card",
					type === "yellow_card" ? "rcard-card-yellow" : "rcard-card-red",
				)}
			/>
		);
	}
	const Icon =
		type === "penalty_goal" ? CircleDot : type === "own_goal" ? Undo2 : Goal;
	return (
		<>
			<Icon aria-hidden="true" className="rcard-evicon size-4 shrink-0" />
			<span className="sr-only">{t(`event.${type}`)}</span>
		</>
	);
}

function EventText({ event }: { event: MatchEvent }) {
	const t = useTranslations("ResultCard");
	return (
		<>
			<EventIcon type={event.type} />
			<span className="rcard-who">
				{event.playerName ? (
					<span className="font-semibold">{event.playerName}</span>
				) : (
					<span className="text-muted">{t("unknownPlayer")}</span>
				)}
				{event.jersey !== null ? (
					<span className="num text-muted"> #{event.jersey}</span>
				) : null}
				{event.type === "penalty_goal" ? (
					<span className="text-muted"> · {t("penaltyTag")}</span>
				) : null}
				{event.type === "own_goal" ? (
					<span className="text-muted"> · {t("ownGoalTag")}</span>
				) : null}
			</span>
		</>
	);
}

/**
 * Tarjeta de un partido FINALIZADO: una sola fila (local, marcador grande,
 * visitante) y debajo el detalle plegable (goles y tarjetas) como linea de
 * tiempo espejada al marcador. La base es `<details>`: sin JavaScript el
 * resumen nativo abre y cierra; con JavaScript lo maneja el IconButton.
 * Los eventos llegan ya en el HTML (ISR).
 */
export function ResultCard({
	match,
	events,
	showStage,
}: {
	match: Match;
	events?: MatchEvent[];
	showStage?: string;
}) {
	const t = useTranslations("ResultCard");
	const tc = useTranslations("Common");
	const tFav = useTranslations("Favorite");
	const locale = useLocale();
	const [favorite] = useFavorite();
	const [open, setOpen] = useState(false);
	const [js, setJs] = useState(false);
	const panelId = useId();
	useEffect(() => setJs(true), []);

	const winner = winnerSide(match);
	const isFav =
		favorite !== null &&
		(match.home.slug === favorite || match.away.slug === favorite);
	const state = detailState(match, events);
	const rows = state === "events" ? detailRows(match, events ?? []) : [];
	const score = (n: number | null) => (n === null ? "–" : n);
	const toggleLabel = open ? t("hideDetail") : t("showDetail");

	return (
		<li className={cn("rcard", isFav && "match-fav")}>
			<div className="rcard-meta">
				<span>
					<time dateTime={match.date} className="num font-medium text-ink">
						{formatShortDay(match.date, locale)}
					</time>{" "}
					<span className="num">{formatTime(match.date, locale)}</span>
					{showStage ? <span> · {showStage}</span> : null}
				</span>
				<span className="flex items-center gap-2">
					{isFav ? (
						<span className="flex items-center gap-1 font-semibold text-fav">
							<Star aria-hidden="true" className="size-3 fill-fav" />
							{tFav("matchBadge")}
						</span>
					) : null}
					<span className="rcard-final">{tc("finalShort")}</span>
				</span>
			</div>

			<div className="rcard-row">
				<TeamBlock team={match.home} side="home" won={winner === "home"} />
				<p className="rcard-score num">
					<span className="sr-only">
						{t("scoreAria", {
							home: match.home.name,
							hs: score(match.homeScore),
							away: match.away.name,
							as: score(match.awayScore),
						})}
					</span>
					<span
						aria-hidden="true"
						className={cn(winner === "away" && "rcard-lost")}
					>
						{score(match.homeScore)}
					</span>
					<span aria-hidden="true" className="rcard-dash">
						-
					</span>
					<span
						aria-hidden="true"
						className={cn(winner === "home" && "rcard-lost")}
					>
						{score(match.awayScore)}
					</span>
				</p>
				<TeamBlock team={match.away} side="away" won={winner === "away"} />
			</div>

			<div className="rcard-foot">
				{js ? (
					<div className="rcard-toggle">
						<IconButton
							label={toggleLabel}
							side="right"
							icon={ChevronDown}
							iconClassName={cn("rcard-chev", open && "rcard-chev-open")}
							expanded={open}
							controls={panelId}
							onClick={() => setOpen((o) => !o)}
						/>
					</div>
				) : null}
				<details
					open={open}
					className="rcard-details"
					// Sin JS el resumen nativo cambia `open`; con JS lo controla el boton.
				>
					<summary
						className="rcard-sum"
						aria-hidden={js}
						tabIndex={js ? -1 : 0}
					>
						<ChevronDown aria-hidden="true" className="rcard-chev size-5" />
						<span className="sr-only">{t("showDetail")}</span>
					</summary>
					<div id={panelId} className="rcard-panel">
						{state === "events" ? (
							<ol className="rcard-tl" aria-label={t("detailLabel")}>
								{rows.map(({ event, side }) => (
									<li key={event.id} className="rcard-ev">
										<div className="rcard-cell rcard-cell-home">
											{side === "home" ? <EventText event={event} /> : null}
										</div>
										<span className="rcard-min num">{minuteLabel(event)}</span>
										<div className="rcard-cell rcard-cell-away">
											{side === "away" ? <EventText event={event} /> : null}
										</div>
									</li>
								))}
							</ol>
						) : (
							<p className="rcard-empty">
								{state === "noGoals" ? t("noGoals") : t("noDetail")}
							</p>
						)}
					</div>
				</details>
			</div>
		</li>
	);
}
