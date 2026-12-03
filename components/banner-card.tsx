import type { LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { TeamRef } from "@/lib/data/types";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { bannerNameSize } from "@/lib/ui/home-banners";
import { patternPaint } from "@/lib/ui/pattern-paint";
import { cn } from "@/lib/utils";
import { CrestLink } from "./crest-link";
import { PlayWhenVisible } from "./play-when-visible";

type BannerVars = CSSProperties & Record<`--${string}`, string>;

/**
 * Banner vertical de un equipo (campeon, lider anual, lider de zona), mismo
 * lenguaje que las cartas de /equipos: fondo plano con las bandas del club,
 * escudo HD y placa oscura con pestana. Todo el texto va sobre la placa
 * (nada sobre el color del club). El titulo (h3) va en la pestana: en el
 * banner principal es la frase grande en Anton, en un lider es la etiqueta en
 * mono. El escudo es el enlace a la ficha. Con `champion` suma el halo y la
 * flotacion del escudo (pausa fuera de pantalla).
 */
export function BannerCard({
	variant,
	title,
	titleId,
	icon: Icon,
	iconFilled,
	team,
	points,
	unit,
	detail,
	champion = false,
	className,
}: {
	variant: "hero" | "leader";
	title: string;
	titleId: string;
	icon: LucideIcon;
	iconFilled?: boolean;
	team: TeamRef;
	/** Sin puntos (p. ej. campeon del cuadro de llaves) no se dibuja el numero. */
	points?: number;
	unit?: string;
	detail?: ReactNode;
	champion?: boolean;
	className?: string;
}) {
	const crest = getCrestSrc(team.slug);
	const { colors, pattern } = getTeamColors(team.slug);
	const hero = variant === "hero";
	const vars: BannerVars = {
		"--bn-paint": patternPaint(colors, pattern),
		"--bn-name": `${bannerNameSize(team.name, hero ? 8.5 : 7.5)}cqw`,
		"--bn-tab": hero ? "92%" : "86%",
	};
	return (
		<section
			aria-labelledby={titleId}
			className={cn("bn", hero && "bn-hero", className)}
			data-champion={champion ? "true" : undefined}
			style={vars}
		>
			<div className="bn-stage">
				<CrestLink
					href={`/equipos/${team.slug}`}
					name={team.name}
					className="bn-crest-link"
				>
					{crest ? (
						// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
						<img
							src={getCrestHdSrc(team.slug) ?? crest}
							alt=""
							width={176}
							height={176}
							decoding="async"
							fetchPriority="high"
							className="bn-crest"
						/>
					) : (
						<span aria-hidden="true" className="bn-crest" />
					)}
				</CrestLink>
				<span aria-hidden="true" className="bn-badge">
					<Icon className={cn(iconFilled && "fill-current")} />
				</span>
			</div>
			<div className="bn-head">
				{hero ? (
					<h3 id={titleId} className="bn-title font-card-display">
						{title}
					</h3>
				) : (
					<h3 id={titleId} className="bn-label font-card-mono">
						{title}
					</h3>
				)}
			</div>
			<div className="bn-plate">
				<p className="bn-name font-card-name">{team.name}</p>
				{points !== undefined ? (
					<p className="bn-pts">
						<span className="bn-num font-card-display">{points}</span>
						<span className="bn-unit font-card-mono">{unit}</span>
					</p>
				) : null}
				{detail ? <p className="bn-detail font-card-mono">{detail}</p> : null}
			</div>
			{champion ? <PlayWhenVisible /> : null}
		</section>
	);
}
