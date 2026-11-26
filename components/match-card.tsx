import { useLocale, useTranslations } from "next-intl";
import { playoffStage } from "@/lib/analytics/matches";
import type { Match } from "@/lib/data/types";
import {
	dayKey,
	formatLongDay,
	formatShortDay,
	formatTime,
} from "@/lib/format";
import { Link } from "@/lib/i18n";
import {
	getAmbientSrc,
	getCrestHdSrc,
	getCrestSrc,
	getTeamColors,
} from "@/lib/teams";
import { gridColumns, halfStyle } from "@/lib/ui/match-card";
import { FavoriteMatchMark } from "./favorite-mark";

type Team = Match["home"];

function Half({ team, side }: { team: Team; side: "home" | "away" }) {
	const crest = getCrestSrc(team.slug);
	const ambient = getAmbientSrc(team.slug);
	const style = halfStyle(crest ? getTeamColors(team.slug).colors : null);
	return (
		<>
			<span
				aria-hidden="true"
				className={`mcard-half mcard-half-${side}`}
				style={{ background: style.background }}
			>
				{/* Textura ambiental: el escudo en 96 px ya desenfocado (npm run crests:ambient), ampliado por CSS sin filter. */}
				{ambient ? (
					<span
						className="mcard-amb"
						style={{ backgroundImage: `url(${ambient})` }}
					/>
				) : null}
			</span>
			<span className={`mcard-team mcard-team-${side}`}>
				{crest ? (
					// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
					<img
						src={getCrestHdSrc(team.slug) ?? crest}
						alt=""
						width={112}
						height={131}
						loading="lazy"
						decoding="async"
						className="mcard-crest"
					/>
				) : (
					<span aria-hidden="true" className="mcard-crest" />
				)}
				{/* El nombre no se muestra: tooltip al pasar el mouse o con foco; el aria-label del enlace ya lo dice. */}
				<span aria-hidden="true" className="mcard-tip">
					{team.name}
				</span>
			</span>
		</>
	);
}

/**
 * Tarjeta de un partido PROXIMO. Cada mitad toma el color (o gradiente) del
 * escudo de su equipo mas una textura ambiental (el mismo escudo, grande y
 * desenfocado), separadas por una diagonal "/". En el centro, "VS" grande y
 * debajo el chip con dia, hora y fase. Todo es estatico: los
 * colores salen de lib/teams/colors.json en build. Es un enlace al dia del
 * partido (con todos los partidos de esa jornada).
 */
export function MatchCard({ match }: { match: Match }) {
	const t = useTranslations("MatchCard");
	const tStage = useTranslations("Stage");
	const tFix = useTranslations("Fixture");
	const locale = useLocale();
	const stageKey =
		match.phaseKind === "playoff" ? playoffStage(match.round) : null;
	const tag = stageKey ? tStage(stageKey) : tFix("round", { n: match.round });
	const time = formatTime(match.date, locale);
	const label = t("label", {
		home: match.home.name,
		away: match.away.name,
		date: formatLongDay(match.date, locale),
		time,
	});
	return (
		<div className="lift rounded-2xl">
			<Link
				href={`/fixture/dia/${dayKey(match.date)}`}
				aria-label={label}
				className="mcard"
			>
				<Half team={match.home} side="home" />
				<Half team={match.away} side="away" />
				<span aria-hidden="true" className="mcard-cut" />
				<span className="mcard-mid" aria-hidden="true">
					<span className="mcard-vs">VS</span>
					<span className="mcard-chip">
						<span className="mcard-date">
							{formatShortDay(match.date, locale)}
						</span>
						<time dateTime={match.date} className="mcard-time num">
							{time}
							<span className="mcard-hs">{t("time")}</span>
						</time>
						<span className="mcard-tag">{tag}</span>
					</span>
				</span>
				<FavoriteMatchMark
					home={match.home.slug}
					away={match.away.slug}
					label={t("favorite")}
				/>
			</Link>
		</div>
	);
}

/** Grilla responsive de tarjetas: 1 columna en movil, 2 desde 640 px, 3 desde 1024 px (con 2 o 4 tarjetas, 2 columnas: sin huerfanas). */
export function MatchCardGrid({
	matches,
	columns = 3,
}: {
	matches: Match[];
	columns?: 2 | 3;
}) {
	const cols = gridColumns(matches.length, columns);
	return (
		<ul
			className={`stagger grid grid-cols-1 gap-3 ${cols >= 2 ? "sm:grid-cols-2" : ""} ${cols === 3 ? "lg:grid-cols-3" : ""}`}
		>
			{matches.map((m) => (
				<li key={m.id} className="min-w-0">
					<MatchCard match={m} />
				</li>
			))}
		</ul>
	);
}
