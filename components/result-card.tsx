"use client";

import { ChevronDown, CircleDot, Goal, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { playoffStage } from "@/lib/analytics/matches";
import type { Match, MatchEvent } from "@/lib/data/types";
import { formatShortDay, formatTime } from "@/lib/format";
import { stripParts } from "@/lib/ui/match-card";
import {
	detailRows,
	detailState,
	minuteLabel,
	winnerSide,
} from "@/lib/ui/result-card";
import { cn } from "@/lib/utils";
import { FavoriteMatchMark } from "./favorite-mark";
import { IconButton } from "./icon-button";
import { VersusZone } from "./versus-zone";

function EventIcon({ type }: { type: MatchEvent["type"] }) {
	const t = useTranslations("ResultCard");
	if (type === "yellow_card" || type === "red_card") {
		const label = t(`event.${type}`);
		return (
			<span
				role="img"
				aria-label={label}
				className={cn(
					"mcard-card",
					type === "yellow_card" ? "mcard-card-yellow" : "mcard-card-red",
				)}
			/>
		);
	}
	const Icon =
		type === "penalty_goal" ? CircleDot : type === "own_goal" ? Undo2 : Goal;
	return (
		<>
			<Icon aria-hidden="true" className="mcard-evicon size-4 shrink-0" />
			<span className="sr-only">{t(`event.${type}`)}</span>
		</>
	);
}

function EventText({ event }: { event: MatchEvent }) {
	const t = useTranslations("ResultCard");
	return (
		<>
			<EventIcon type={event.type} />
			<span className="mcard-who">
				{event.playerName ? (
					<span className="font-semibold">{event.playerName}</span>
				) : (
					<span className="mcard-dim">{t("unknownPlayer")}</span>
				)}
				{event.jersey !== null ? (
					<span className="num mcard-dim"> #{event.jersey}</span>
				) : null}
				{event.type === "penalty_goal" ? (
					<span className="mcard-dim"> · {t("penaltyTag")}</span>
				) : null}
				{event.type === "own_goal" ? (
					<span className="mcard-dim"> · {t("ownGoalTag")}</span>
				) : null}
			</span>
		</>
	);
}

/**
 * Tarjeta de un partido FINALIZADO: la misma `mcard` de "Proximos partidos"
 * (dos mitades con el patron de su club, diagonal, marcador en Anton al centro
 * y placa oscura con pestana). La placa lleva "Final", dia y hora, y un icono
 * (chevron) que despliega el detalle (goles y tarjetas) DENTRO de la misma
 * carta: la placa se extiende (animacion de alto) sin saltos de layout. Los
 * eventos llegan ya en el HTML (ISR); cerrado, el panel es `inert`.
 * Va dentro de una lista (`ResultsGrid`).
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
	const tm = useTranslations("MatchCard");
	const tStage = useTranslations("Stage");
	const tFix = useTranslations("Fixture");
	const locale = useLocale();
	const [open, setOpen] = useState(false);
	const panelId = useId();

	const winner = winnerSide(match);
	const state = detailState(match, events);
	const rows = state === "events" ? detailRows(match, events ?? []) : [];
	const score = (n: number | null) => (n === null ? "–" : n);
	const pens =
		match.homePenalties != null && match.awayPenalties != null
			? { hp: match.homePenalties, ap: match.awayPenalties }
			: null;
	const stageKey =
		match.phaseKind === "playoff" ? playoffStage(match.round) : null;
	const strip = stripParts({
		day: formatShortDay(match.date, locale),
		time: formatTime(match.date, locale),
		tag:
			showStage ??
			(stageKey ? tStage(stageKey) : tFix("round", { n: match.round })),
	});

	return (
		<li className="min-w-0">
			<div className="lift rounded-xl">
				<div className="mcard mcard-result" data-open={open}>
					<VersusZone
						home={match.home}
						away={match.away}
						linkTeams
						scoreBadge
						center={
							<>
								<span className="sr-only">
									{pens
										? t("scoreAriaPens", {
												home: match.home.name,
												hs: score(match.homeScore),
												away: match.away.name,
												as: score(match.awayScore),
												hp: pens.hp,
												ap: pens.ap,
											})
										: t("scoreAria", {
												home: match.home.name,
												hs: score(match.homeScore),
												away: match.away.name,
												as: score(match.awayScore),
											})}
								</span>
								<span
									aria-hidden="true"
									className={cn(winner === "away" && "mcard-lost")}
								>
									{score(match.homeScore)}
								</span>
								<span aria-hidden="true" className="mcard-dash">
									-
								</span>
								<span
									aria-hidden="true"
									className={cn(winner === "home" && "mcard-lost")}
								>
									{score(match.awayScore)}
								</span>
							</>
						}
					/>
					<FavoriteMatchMark
						home={match.home.slug}
						away={match.away.slug}
						label={tm("favorite")}
					/>
					<div className="mcard-plate mcard-plate-result">
						<span className="mcard-tab">
							<span className="mcard-tag">{strip.tag}</span>
						</span>
						<div className="mcard-bar">
							<span className="mcard-when">
								<span className="mcard-final">{tc("finalShort")}</span>
								{pens ? (
									<span className="mcard-date num">
										{t("penScore", { hp: pens.hp, ap: pens.ap })}
									</span>
								) : null}
								<span className="mcard-date">
									<time dateTime={match.date}>{strip.day}</time>
								</span>
								<span aria-hidden="true" className="mcard-sep" />
								<span className="mcard-time num">
									{strip.time}
									<span className="mcard-hs">{tm("time")}</span>
								</span>
							</span>
							<IconButton
								variant="dark"
								label={open ? t("hideDetail") : t("showDetail")}
								side="left"
								icon={ChevronDown}
								iconClassName={cn("mcard-chev", open && "mcard-chev-open")}
								expanded={open}
								controls={panelId}
								onClick={() => setOpen((o) => !o)}
							/>
						</div>
						<div id={panelId} className="mcard-detail" inert={!open}>
							<div className="mcard-detail-inner">
								{state === "events" ? (
									<ol className="mcard-tl" aria-label={t("detailLabel")}>
										{rows.map(({ event, side }) => (
											<li key={event.id} className="mcard-ev">
												<div className="mcard-cell mcard-cell-home">
													{side === "home" ? <EventText event={event} /> : null}
												</div>
												<span className="mcard-min num">
													{minuteLabel(event)}
												</span>
												<div className="mcard-cell mcard-cell-away">
													{side === "away" ? <EventText event={event} /> : null}
												</div>
											</li>
										))}
									</ol>
								) : (
									<p className="mcard-empty">
										{state === "noGoals" ? t("noGoals") : t("noDetail")}
									</p>
								)}
							</div>
						</div>
					</div>
				</div>
			</div>
		</li>
	);
}
