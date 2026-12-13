import type { CSSProperties, ReactNode } from "react";
import type { TeamRef } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { bannerNameSize, bannerNameSizeMobile } from "@/lib/ui/home-banners";
import { patternPaint } from "@/lib/ui/pattern-paint";
import { cn } from "@/lib/utils";
import { BannerFlip } from "./banner-flip";
import { CrestLink } from "./crest-link";
import { CrestMosaic } from "./crest-mosaic";
import { PlayWhenVisible } from "./play-when-visible";

/** Lienzo y ficha del mosaico del dorso movil, medidos para la franja visible sobre la placa (hero ~350x90 px, lider ~165x55 px). */
const MOSAIC_HERO = { width: 100, height: 26, tile: 16, size: 9.5 } as const;
const MOSAIC_LEADER = { width: 100, height: 34, tile: 28.5, size: 17 } as const;

type BannerVars = CSSProperties & Record<`--${string}`, string>;

/** Textos del giro movil; sin ellos el banner no gira (p. ej. el campeon de las llaves). */
export interface BannerFlipLabels {
	/** Etiqueta corta del titulo para el frente movil ("Campeon", "Zona A"). */
	short: string;
	/** Boton del frente: "Ver datos de {club}". */
	open: string;
	/** Boton del dorso: "Volver". */
	close: string;
	/** Enlace del dorso al equipo: "Ver equipo". */
	seeTeam: string;
}

/**
 * Banner vertical de un equipo (campeon, lider anual, lider de zona), mismo
 * lenguaje que las cartas de /equipos: fondo plano con las bandas del club,
 * escudo HD y placa oscura con pestana. Todo el texto va sobre la placa
 * (nada sobre el color del club). El titulo (h3) va en la pestana: en el
 * banner principal es la frase grande en Anton, en un lider es la etiqueta en
 * mono. El escudo es el enlace a la ficha. Con `champion` suma el halo y la
 * flotacion del escudo (pausa fuera de pantalla).
 *
 * Con `flip`, en movil (<640px) es una carta que gira: el frente deja solo
 * escudo, insignia, nombre y etiqueta corta; los puntos, el detalle, el titulo
 * completo y el enlace al equipo van en el dorso (`BannerFlip`), que repite el
 * lenguaje del dorso de las cartas de equipos: mosaico de escudos en gris sobre
 * los colores del club y placa oscura abajo con pestana. En escritorio
 * no cambia nada.
 */
export function BannerCard({
	variant,
	title,
	titleId,
	icon,
	team,
	points,
	unit,
	detail,
	champion = false,
	flip,
	className,
}: {
	variant: "hero" | "leader";
	title: string;
	titleId: string;
	/** Insignia ya armada (`<Trophy />`): un componente servidor no puede pasar funciones. */
	icon: ReactNode;
	team: TeamRef;
	/** Cifra grande de la placa: puntos, o un texto como el marcador de la final ("2-1"). Sin ella (p. ej. campeon del cuadro de llaves) no se dibuja. */
	points?: number | string;
	unit?: string;
	detail?: ReactNode;
	champion?: boolean;
	flip?: BannerFlipLabels;
	className?: string;
}) {
	const crest = getCrestSrc(team.slug);
	const { colors, pattern } = getTeamColors(team.slug);
	const hero = variant === "hero";
	const vars: BannerVars = {
		"--bn-paint": patternPaint(colors, pattern),
		"--bn-name": `${bannerNameSize(team.name, hero ? 8.5 : 7.5)}cqw`,
		"--bn-name-m": `${bannerNameSizeMobile(team.name, hero)}cqw`,
		"--bn-tab": hero ? "92%" : "86%",
	};
	const titleClass = hero
		? "bn-title font-card-display"
		: "bn-label font-card-mono";
	const pts =
		points !== undefined ? (
			<p className="bn-pts">
				<span className="bn-num font-card-display">{points}</span>
				<span className="bn-unit font-card-mono">{unit}</span>
			</p>
		) : null;
	const detailText = detail ? (
		<p className="bn-detail font-card-mono">{detail}</p>
	) : null;

	const body = (
		<>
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
					{icon}
				</span>
			</div>
			<div className="bn-head">
				<h3 id={titleId} className={titleClass}>
					{flip ? (
						<>
							<span className="bn-t-full">{title}</span>
							<span className="bn-t-short">{flip.short}</span>
						</>
					) : (
						title
					)}
				</h3>
			</div>
			<div className="bn-plate">
				<p className="bn-name font-card-name">{team.name}</p>
				{flip ? (
					<>
						{pts && <div className="bn-data">{pts}</div>}
						{detailText && <div className="bn-data">{detailText}</div>}
					</>
				) : (
					<>
						{pts}
						{detailText}
					</>
				)}
			</div>
		</>
	);

	if (!flip) {
		return (
			<section
				aria-labelledby={titleId}
				className={cn("bn", hero && "bn-hero", className)}
				data-champion={champion ? "true" : undefined}
				style={vars}
			>
				{body}
				{champion ? <PlayWhenVisible /> : null}
			</section>
		);
	}

	return (
		<BannerFlip
			className={cn("bn", hero && "bn-hero", className)}
			style={vars}
			label={title}
			champion={champion}
			open={flip.open}
			close={flip.close}
			front={body}
			back={
				<>
					<div className="bn-stage bn-back-stage">
						{crest ? (
							<CrestMosaic
								crest={crest}
								{...(hero ? MOSAIC_HERO : MOSAIC_LEADER)}
							/>
						) : null}
					</div>
					<div className="bn-head">
						<p className="bn-back-title font-card-mono">
							{hero ? title : flip.short}
						</p>
					</div>
					<div className="bn-plate bn-back-plate">
						<div className="bn-back-data">
							{pts}
							{detailText}
						</div>
						<Link
							href={`/equipos/${team.slug}`}
							className="bn-back-link font-card-mono"
						>
							{flip.seeTeam}
							<span className="sr-only"> {team.name}</span>
						</Link>
					</div>
				</>
			}
		/>
	);
}
