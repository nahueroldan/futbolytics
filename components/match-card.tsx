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
import { gridColumns, stripParts } from "@/lib/ui/match-card";
import { FavoriteMatchMark } from "./favorite-mark";
import { VersusZone } from "./versus-zone";

/**
 * Tarjeta de un partido PROXIMO. Arriba, dos mitades separadas por una
 * diagonal "/", cada una con el color (o degradado) del escudo de su equipo y
 * SOLO el escudo HD: ningun texto va sobre el color del equipo. En la
 * diagonal, una insignia "VS" de superficie neutra. Abajo, una franja neutra
 * (colores de superficie del sitio) con dia, hora (obligatoria) y fase. Es un
 * enlace al dia del partido (con todos los partidos de esa jornada).
 */
export function MatchCard({ match }: { match: Match }) {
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
	const label = t("label", {
		home: match.home.name,
		away: match.away.name,
		date: formatLongDay(match.date, locale),
		time: strip.time,
	});
	return (
		<div className="lift rounded-2xl">
			<Link
				href={`/fixture/dia/${dayKey(match.date)}`}
				aria-label={label}
				className="mcard"
			>
				<VersusZone home={match.home} away={match.away}>
					<FavoriteMatchMark
						home={match.home.slug}
						away={match.away.slug}
						label={t("favorite")}
					/>
				</VersusZone>
				<span className="mcard-strip">
					<span className="mcard-when">
						<span className="mcard-date">{strip.day}</span>
						<span aria-hidden="true" className="mcard-sep">
							·
						</span>
						<time dateTime={match.date} className="mcard-time num">
							{strip.time}
							<span className="mcard-hs">{t("time")}</span>
						</time>
					</span>
					<span className="mcard-tag">{strip.tag}</span>
				</span>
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
