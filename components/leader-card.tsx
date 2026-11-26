import { Star, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { leaderStyle } from "@/lib/ui/match-card";
import { cn } from "@/lib/utils";
import { CrestLink } from "./crest-link";

/**
 * Tarjeta de lider (tabla anual o zona). Mismo fondo que las mitades de las
 * tarjetas versus: colores del escudo en degradado (un color: plano con un
 * degradado sutil). El escudo es el protagonista; el nombre del equipo no se
 * muestra: va en el tooltip del escudo (hover y foco) y como texto para
 * lectores. Con `champion` el escudo flota con un halo (solo transform y
 * opacity, sin animacion con prefers-reduced-motion).
 */
export function LeaderCard({
	label,
	team,
	points,
	played,
	champion = false,
	className,
}: {
	label: string;
	team: TeamRef;
	points: number;
	played: number;
	champion?: boolean;
	className?: string;
}) {
	const t = useTranslations("Home");
	const crest = getCrestSrc(team.slug);
	const style = leaderStyle(crest ? getTeamColors(team.slug).colors : null);
	const Icon = champion ? Trophy : Star;
	return (
		<div
			className={cn("lcard lift", champion && "lcard-champion", className)}
			style={
				{
					background: style.background,
					"--lc-fg": style.color,
					"--lc-plate": style.plate ?? "transparent",
				} as React.CSSProperties
			}
		>
			{champion ? <span aria-hidden="true" className="lcard-sheen" /> : null}
			<div className="lcard-body">
				<p className="eyebrow lcard-label">{label}</p>
				<span className="sr-only">{team.name}</span>
				<p className="lcard-pts num">{points}</p>
				<p className="lcard-sub">{t("ptsIn", { n: played })}</p>
			</div>
			<CrestLink href={`/equipos/${team.slug}`} name={team.name}>
				<span aria-hidden="true" className="lcard-halo" />
				<span aria-hidden="true" className="lcard-crest">
					{crest ? (
						// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
						<img
							src={getCrestHdSrc(team.slug) ?? crest}
							alt=""
							width={128}
							height={128}
							decoding="async"
							className="size-full object-contain"
						/>
					) : null}
				</span>
				<span aria-hidden="true" className="lcard-badge">
					<Icon className="size-4 fill-current" />
				</span>
			</CrestLink>
		</div>
	);
}
