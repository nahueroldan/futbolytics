import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { TeamRef } from "@/lib/data/types";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { halfPaint } from "@/lib/ui/match-card";
import { cn } from "@/lib/utils";
import { CrestLink } from "./crest-link";
import { PlayWhenVisible } from "./play-when-visible";

/**
 * Tarjeta de resumen de un equipo (campeon, lider anual, lider de zona) con el
 * mismo sistema de diseno que el versus: zona de color del club con el escudo
 * HD y su sombra, y debajo una franja neutra con el dato (etiqueta, puntos y
 * detalle). Ningun texto va sobre el color del club. El nombre va como texto
 * para lectores y en el tooltip del escudo. Con `champion` suma el halo y la
 * flotacion del escudo (que pausa fuera de pantalla) y el confeti.
 */
export function SummaryCard({
	label,
	titleId,
	icon: Icon,
	iconFilled,
	team,
	points,
	unit,
	detail,
	champion = false,
	confetti,
	className,
}: {
	label: string;
	titleId: string;
	icon: LucideIcon;
	iconFilled?: boolean;
	team: TeamRef;
	points: number;
	unit: string;
	detail: ReactNode;
	champion?: boolean;
	confetti?: ReactNode;
	className?: string;
}) {
	const crest = getCrestSrc(team.slug);
	const paint = halfPaint(crest ? getTeamColors(team.slug).colors : null);
	return (
		<section
			aria-labelledby={titleId}
			className={cn("mcard scard lift", className)}
			data-champion={champion ? "true" : undefined}
		>
			<div
				className="scard-zone"
				data-edge={paint.edge}
				style={{ background: paint.background }}
			>
				{confetti}
				<CrestLink
					href={`/equipos/${team.slug}`}
					name={team.name}
					className="scard-crest-link"
				>
					{crest ? (
						// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
						<img
							src={getCrestHdSrc(team.slug) ?? crest}
							alt=""
							width={150}
							height={150}
							decoding="async"
							className="mcard-crest scard-img"
						/>
					) : (
						<span aria-hidden="true" className="mcard-crest" />
					)}
				</CrestLink>
				<span aria-hidden="true" className="scard-badge">
					<Icon className={cn("size-4", iconFilled && "fill-current")} />
				</span>
			</div>
			<div className="mcard-strip scard-strip">
				<div className="min-w-0">
					<h3 id={titleId} className="mcard-tag scard-label">
						{label}
					</h3>
					<span className="sr-only">{team.name}</span>
					<p className="scard-detail">{detail}</p>
				</div>
				<p className="scard-pts">
					<span className="scard-num num">{points}</span>
					<span className="scard-unit">{unit}</span>
				</p>
			</div>
			{champion ? <PlayWhenVisible /> : null}
		</section>
	);
}
