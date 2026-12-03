import type { ReactNode } from "react";
import type { Match } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { patternPaint } from "@/lib/ui/pattern-paint";

type Team = Match["home"];

function Half({
	team,
	side,
	linkTeams,
}: {
	team: Team;
	side: "home" | "away";
	linkTeams: boolean;
}) {
	const crest = getCrestSrc(team.slug);
	const { colors, pattern } = getTeamColors(team.slug);
	const paint = patternPaint(colors, pattern);
	const inner = (
		<>
			{crest ? (
				// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
				<img
					src={getCrestHdSrc(team.slug) ?? crest}
					alt=""
					width={112}
					height={112}
					loading="lazy"
					decoding="async"
					className="mcard-crest"
				/>
			) : (
				<span aria-hidden="true" className="mcard-crest" />
			)}
			{/* El nombre no se muestra: tooltip al pasar el mouse o con foco. */}
			<span aria-hidden="true" className="mcard-tip">
				{team.name}
			</span>
		</>
	);
	return (
		<>
			<span
				aria-hidden="true"
				className={`mcard-half mcard-half-${side}`}
				style={{ background: paint }}
			/>
			{linkTeams ? (
				<Link
					href={`/equipos/${team.slug}`}
					aria-label={team.name}
					className={`mcard-team mcard-team-${side}`}
				>
					{inner}
				</Link>
			) : (
				<span className={`mcard-team mcard-team-${side}`}>{inner}</span>
			)}
		</>
	);
}

/**
 * Versus de las tarjetas de enfrentamiento (proximos, resultados, cara a cara).
 * Mismo lenguaje que las cartas de equipos: cada mitad pinta el patron plano de
 * bandas de su club (`patternPaint`), separadas por una diagonal "/" con una
 * insignia central (por defecto "VS"; en resultados, el marcador) y escudos HD
 * en 2D, sin sombra. Con `linkTeams` cada escudo enlaza a su equipo.
 *
 * Con `framed` (resultados y cara a cara) la zona lleva su propio marco oscuro,
 * radio sutil y una placa inferior (#1a1a1a) con pestana y los dos nombres;
 * sin `framed` solo es la zona y el marco y la placa los pone quien la usa
 * (`MatchCard`).
 */
export function VersusZone({
	home,
	away,
	center,
	linkTeams = false,
	scoreBadge = false,
	framed = false,
	className,
	children,
}: {
	home: Team;
	away: Team;
	center?: ReactNode;
	linkTeams?: boolean;
	scoreBadge?: boolean;
	framed?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	const zone = (
		<span className={`mcard-zone${framed ? " mcard-zone-solo" : ""}`}>
			<Half team={home} side="home" linkTeams={linkTeams} />
			<Half team={away} side="away" linkTeams={linkTeams} />
			<span aria-hidden="true" className="mcard-cut" />
			<span
				className={`mcard-vs${scoreBadge ? " mcard-vs-score" : ""}`}
				aria-hidden={scoreBadge ? undefined : "true"}
			>
				{center ?? "VS"}
			</span>
			{children}
		</span>
	);
	if (!framed) return zone;
	return (
		<span className={`mcard mcard-framed ${className ?? ""}`}>
			{zone}
			<span aria-hidden="true" className="mcard-plate mcard-names">
				<span className="mcard-tabcut" />
				<span className="mcard-nm mcard-nm-home">{home.name}</span>
				<span className="mcard-nm mcard-nm-away">{away.name}</span>
			</span>
		</span>
	);
}
