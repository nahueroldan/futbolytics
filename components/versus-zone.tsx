import type { ReactNode } from "react";
import type { Match } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { halfPaint } from "@/lib/ui/match-card";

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
	const paint = halfPaint(crest ? getTeamColors(team.slug).colors : null);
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
				style={{ background: paint.background }}
			/>
			{linkTeams ? (
				<Link
					href={`/equipos/${team.slug}`}
					aria-label={team.name}
					className={`mcard-team mcard-team-${side}`}
					data-edge={paint.edge}
				>
					{inner}
				</Link>
			) : (
				<span
					className={`mcard-team mcard-team-${side}`}
					data-edge={paint.edge}
				>
					{inner}
				</span>
			)}
		</>
	);
}

/**
 * Zona de color del versus, compartida por TODAS las tarjetas de enfrentamiento
 * (proximos, resultados, cara a cara): dos mitades con el color (o degradado)
 * de cada escudo, separadas por una diagonal "/", solo escudos HD con sombra y
 * una insignia central (por defecto "VS"; en resultados, el marcador).
 * Con `linkTeams` cada escudo enlaza a su equipo.
 */
export function VersusZone({
	home,
	away,
	center,
	linkTeams = false,
	scoreBadge = false,
	className,
	children,
}: {
	home: Team;
	away: Team;
	center?: ReactNode;
	linkTeams?: boolean;
	scoreBadge?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	return (
		<span className={`mcard-zone ${className ?? ""}`}>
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
}
