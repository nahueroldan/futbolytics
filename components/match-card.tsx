import { useLocale, useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { playoffStage } from "@/lib/analytics/matches";
import { compHref, DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import type { Match } from "@/lib/data/types";
import { dayKey, formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import { gridColumns, stripParts } from "@/lib/ui/match-card";
import { FavoriteMatchMark } from "./favorite-mark";
import { VersusZone } from "./versus-zone";

/**
 * Tarjeta de un partido PROXIMO, mismo lenguaje que las cartas de equipos:
 * marco oscuro con radio sutil, arriba el versus (cada mitad con el patron de
 * bandas de su club, diagonal "/" e insignia "VS", solo escudos) y abajo la
 * placa oscura con pestana (la fase va en la pestana; dia y hora en la placa,
 * texto claro AA). Es un enlace al dia del partido (con todos los partidos de
 * esa jornada).
 */
export function MatchCard({
	match,
	favoriteMark = true,
}: {
	match: Match;
	/** Pill "Mi equipo" (solo en "Proximos partidos": inicio y ficha, no en el fixture). */
	favoriteMark?: boolean;
}) {
	const t = useTranslations("MatchCard");
	const tStage = useTranslations("Stage");
	const tFix = useTranslations("Fixture");
	const locale = useLocale();
	const stageKey =
		match.phaseKind === "playoff" ? playoffStage(match.round) : null;
	const strip = stripParts({
		day: formatShortDay(match.date, locale),
		time: formatTime(match.date, locale),
		tag: stageKey ? tStage(stageKey) : tFix("round", { n: match.round }),
	});
	return (
		<div className="lift rounded-xl">
			<Link
				href={compHref(
					match.competitionKey ?? DEFAULT_COMPETITION_KEY,
					"fixture",
					"dia",
					dayKey(match.date),
				)}
				className="mcard"
			>
				<VersusZone home={match.home} away={match.away} />
				<FavoriteMatchMark
					home={match.home.slug}
					away={match.away.slug}
					label={favoriteMark ? t("favorite") : undefined}
				/>
				<span className="mcard-plate">
					<span className="mcard-tab">
						<span className="mcard-tag">{strip.tag}</span>
					</span>
					<span className="mcard-when">
						<span className="mcard-date">{strip.day}</span>
						<span aria-hidden="true" className="mcard-sep" />
						<time dateTime={match.date} className="mcard-time num">
							{strip.time}
							<span className="mcard-hs">{t("time")}</span>
						</time>
					</span>
				</span>
			</Link>
		</div>
	);
}

/**
 * Grilla responsive de tarjetas: 1 columna en movil, 2 desde 640 px, 3 desde 1024 px
 * (con 2 o 4 tarjetas, 2 columnas: sin huerfanas). Con `userColumns` (solo el inicio)
 * la preferencia del usuario (`--home-cols-upcoming`, desde 640 px) reemplaza esas
 * columnas; sin preferencia vale lo automatico de siempre (`.upcoming-grid`, globals.css).
 */
export function MatchCardGrid({
	matches,
	columns = 3,
	userColumns = false,
	favoriteMark = false,
}: {
	matches: Match[];
	columns?: 2 | 3;
	userColumns?: boolean;
	/** Con la pill "Mi equipo": solo el modulo "Proximos partidos" del inicio. */
	favoriteMark?: boolean;
}) {
	const cols = gridColumns(matches.length, columns);
	return (
		<ul
			className={
				userColumns
					? "stagger upcoming-grid"
					: `stagger grid grid-cols-1 gap-3 ${cols >= 2 ? "sm:grid-cols-2" : ""} ${cols === 3 ? "lg:grid-cols-3" : ""}`
			}
			style={
				userColumns
					? ({
							"--auto-sm": Math.min(cols, 2),
							"--auto-lg": cols,
						} as CSSProperties)
					: undefined
			}
		>
			{matches.map((m) => (
				<li key={m.id} className="min-w-0">
					<MatchCard match={m} favoriteMark={favoriteMark} />
				</li>
			))}
		</ul>
	);
}
