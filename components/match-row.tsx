import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type Outcome, outcomeFor } from "@/lib/analytics/matches";
import type { Match } from "@/lib/data/types";
import { formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { TeamBadge } from "./team-badge";

function TeamLink({
	team,
	strong,
	reverse,
	stacked,
}: {
	team: Match["home"];
	strong: boolean;
	reverse?: boolean;
	stacked?: boolean;
}) {
	return (
		<Link
			href={`/equipos/${team.slug}`}
			className={cn(
				"flex min-w-0 items-center gap-2 hover:underline",
				reverse && !stacked && "sm:flex-row-reverse",
				strong ? "font-bold" : "font-medium",
			)}
		>
			<TeamBadge
				slug={team.slug}
				name={team.name}
				shortCode={team.shortCode}
				size="sm"
			/>
			<span className="truncate">{team.name}</span>
		</Link>
	);
}

const PILL: Record<Outcome, string> = {
	W: "text-win border-win",
	D: "text-draw border-draw",
	L: "text-loss border-loss",
};

/**
 * Fila de partido. Con `perspective` agrega el resultado desde el punto de
 * vista de ese equipo (letra + color).
 */
export function MatchRow({
	match,
	perspective,
	showStage,
	stacked,
	highlight,
}: {
	match: Match;
	perspective?: string;
	showStage?: string;
	/** Dos filas siempre (para columnas angostas). */
	stacked?: boolean;
	/** Partido del equipo favorito: fondo sutil, estrella y texto para lectores. */
	highlight?: boolean;
}) {
	const t = useTranslations("Common");
	const tFav = useTranslations("Favorite");
	const locale = useLocale();
	const played = match.status === "finished" && match.homeScore !== null;
	const outcome = perspective ? outcomeFor(match, perspective) : null;
	const venue: "home" | "away" | null =
		perspective === match.homeId
			? "home"
			: perspective === match.awayId
				? "away"
				: null;
	const homeWon = played && (match.homeScore ?? 0) > (match.awayScore ?? 0);
	const awayWon = played && (match.awayScore ?? 0) > (match.homeScore ?? 0);

	const statusLabel =
		match.status === "scheduled"
			? null
			: match.status === "finished"
				? t("finalShort")
				: t(`status.${match.status}`);

	return (
		<li
			className={cn(
				"match",
				stacked && "match-stacked",
				highlight && "match-fav",
			)}
		>
			<div className="text-xs leading-tight text-muted">
				<time dateTime={match.date} className="block num font-medium text-ink">
					{formatShortDay(match.date, locale)}
				</time>
				<span className="num">{formatTime(match.date, locale)}</span>
				{showStage ? <span className="block">{showStage}</span> : null}
				{highlight ? (
					<span className="mt-0.5 flex items-center gap-1 font-semibold text-fav">
						<Star aria-hidden="true" className="size-3 fill-fav" />
						{tFav("matchBadge")}
					</span>
				) : null}
			</div>
			<div className="flex items-center gap-3">
				<div className="match-teams min-w-0 flex-1">
					<div className="match-home flex min-w-0">
						<TeamLink
							team={match.home}
							strong={homeWon}
							reverse
							stacked={stacked}
						/>
					</div>
					<span
						className={cn(
							"match-hs num text-base",
							homeWon ? "font-bold" : "font-medium",
						)}
					>
						{played ? match.homeScore : "–"}
					</span>
					<span aria-hidden="true" className="match-dash">
						-
					</span>
					<span
						className={cn(
							"match-as num text-base",
							awayWon ? "font-bold" : "font-medium",
						)}
					>
						{played ? match.awayScore : "–"}
					</span>
					<div className="match-away flex min-w-0">
						<TeamLink team={match.away} strong={awayWon} stacked={stacked} />
					</div>
				</div>
				<div className="flex w-[4.75rem] shrink-0 flex-col items-end gap-1 text-xs">
					{venue ? (
						<span
							role="img"
							aria-label={t(`venue.${venue}`)}
							title={t(`venue.${venue}`)}
							className="inline-flex size-5 items-center justify-center rounded-full border border-line font-bold text-muted"
						>
							<span aria-hidden="true">{t(`venueShort.${venue}`)}</span>
						</span>
					) : null}
					{outcome ? (
						<span
							className={cn(
								"rounded-[3px] border px-1.5 py-0.5 font-bold",
								PILL[outcome],
							)}
						>
							{t(`outcomeLong.${outcome}`)}
						</span>
					) : null}
					{statusLabel && !outcome ? (
						<span className="text-muted">{statusLabel}</span>
					) : null}
				</div>
			</div>
		</li>
	);
}
