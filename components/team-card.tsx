"use client";

import { RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { TeamRef } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { accentOnPlate, patternPaint } from "@/lib/ui/pattern-paint";
import { carouselName, nameSize, padPosition } from "@/lib/ui/team-carousel";
import { CrestMosaic } from "./crest-mosaic";
import { FavoriteButton } from "./favorite-button";

export interface TeamTile {
	team: TeamRef;
	zone: { group: string | null; position: number } | null;
	annual: {
		position: number;
		points: number;
		played: number;
		won: number;
		drawn: number;
		lost: number;
		goalsFor: number;
		goalsAgainst: number;
	} | null;
}

type CardVars = CSSProperties & Record<`--${string}`, string>;

/**
 * Carta coleccionable de un equipo. Frente: fondo plano con las bandas de la
 * camiseta, escudo HD y placa oscura con las estadisticas de la temporada.
 * Dorso: escudo en mosaico sobre los mismos colores. Un <button> da vuelta la
 * carta (rotateY 180); "Ver ficha" es un enlace aparte (la carta no es un <a>).
 * La cara que no se ve queda aria-hidden e inert (fuera del orden de tab).
 */
export function TeamCard({
	tile,
	season,
	onFlipChange,
	priority = false,
	active = true,
	kind = "league",
	unit = "group",
}: {
	tile: TeamTile;
	season: string;
	/** Avisa cada vez que la carta cambia de cara (el carrusel lo anuncia con aria-live). */
	onFlipChange?: (slug: string, flipped: boolean) => void;
	/** Primera carta visible: el escudo es el LCP de la pagina, se carga sin demora. */
	priority?: boolean;
	/** Carta activa (centrada) del carrusel: tocar el cuerpo de una carta lateral no la gira, solo la centra (lo hace el carrusel). */
	active?: boolean;
	/** `cup`: las cifras son de la fase de grupos y la posicion es la del grupo. */
	kind?: "league" | "cup";
	/** Solo `cup`: "group" (Libertadores) o "zone" (division). */
	unit?: "group" | "zone";
}) {
	const t = useTranslations("Teams");
	const { team, zone, annual } = tile;
	const [flipped, setFlipped] = useState(false);
	const root = useRef<HTMLDivElement>(null);
	// El giro lo hace el usuario: el foco pasa al boton de la cara que queda visible
	// (la otra queda inert y, sin esto, el foco se perderia en el body).
	const moveFocus = useRef(false);
	const flip = (next: boolean) => {
		moveFocus.current = true;
		setFlipped(next);
		onFlipChange?.(team.slug, next);
	};
	useEffect(() => {
		if (!moveFocus.current) return;
		moveFocus.current = false;
		root.current
			?.querySelector<HTMLElement>(
				flipped ? ".tc-back .tc-flip" : ".tc-front .tc-flip",
			)
			?.focus({ preventScroll: true });
	}, [flipped]);
	const crest = getCrestSrc(team.slug);
	const { colors, pattern } = getTeamColors(team.slug);
	const vars: CardVars = {
		"--tc-paint": patternPaint(colors, pattern),
		"--tc-accent": accentOnPlate(colors),
		"--tc-name": `${nameSize(carouselName(team.name))}cqw`,
	};
	if (crest) vars["--tc-crest"] = `url(${crest})`;
	const seasonLabel = t("season", { year: season });
	const flipLabel = t("flip", { team: team.name });
	const num = (n: number | undefined) => (annual ? String(n) : "-");
	const stats = [
		{ key: "statPlayed", value: num(annual?.played) },
		{ key: "statWon", value: num(annual?.won) },
		{ key: "statDrawn", value: num(annual?.drawn) },
		{ key: "statLost", value: num(annual?.lost) },
		{ key: "statGf", value: num(annual?.goalsFor) },
		{ key: "statGa", value: num(annual?.goalsAgainst) },
	] as const;
	const rank = zone?.position ?? annual?.position;

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: solo delega Escape de los botones hijos (los controles reales son los <button>)
		<div
			ref={root}
			className="tc"
			data-flipped={flipped}
			style={vars}
			onKeyDown={(e) => {
				// Escape devuelve la carta al frente.
				if (e.key === "Escape" && flipped) {
					e.preventDefault();
					e.stopPropagation();
					flip(false);
				}
			}}
		>
			<div className="tc-inner">
				{/* biome-ignore lint/a11y/noStaticElementInteractions: comodidad para mouse y tactil; con teclado se usa el boton de girar */}
				<div
					className="tc-face tc-front"
					aria-hidden={flipped}
					inert={flipped}
					onClick={(e) => {
						if (active && !(e.target as HTMLElement).closest("a,button"))
							flip(true);
					}}
				>
					<div className="tc-art" style={{ background: "var(--tc-paint)" }}>
						{crest ? (
							// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
							<img
								src={getCrestHdSrc(team.slug) ?? crest}
								alt=""
								width={176}
								height={176}
								loading={priority ? "eager" : "lazy"}
								fetchPriority={priority ? "high" : undefined}
								decoding="async"
								className="tc-crest"
							/>
						) : null}
					</div>
					<div className="tc-plate" />
					<div className="tc-tab" />
					<div className="tc-info">
						<h2 className="tc-name font-card-title">
							{carouselName(team.name)}
						</h2>
						<p className="tc-season font-card-mono">{seasonLabel}</p>
					</div>
					<dl
						className="tc-stats font-card-mono"
						aria-label={
							annual
								? t(
										kind === "cup" && unit === "group"
											? "statsLabelCup"
											: "statsLabel",
										{
											year: season,
											played: annual.played,
											won: annual.won,
											drawn: annual.drawn,
											lost: annual.lost,
											gf: annual.goalsFor,
											ga: annual.goalsAgainst,
										},
									)
								: t("noStats")
						}
					>
						{stats.map((s) => (
							<div key={s.key} className="tc-stat">
								<dt>{t(s.key)}</dt>
								<dd>{s.value}</dd>
							</div>
						))}
					</dl>
					<div className="tc-foot">
						<span className="tc-num font-card-display">
							{annual ? (
								<span className="sr-only">
									{kind === "cup"
										? t(unit === "zone" ? "zoneRank" : "groupRank", {
												zone: zone?.group ?? "",
												n: annual.position,
											})
										: t("annualRank", { n: annual.position })}
								</span>
							) : null}
							<span aria-hidden="true">{padPosition(annual?.position)}</span>
						</span>
						<span className="tc-pos font-card-mono">
							{rank === undefined ? "" : t("posLabel", { n: rank })}
						</span>
					</div>
					<button
						type="button"
						className="tc-flip"
						aria-pressed={flipped}
						aria-label={flipLabel}
						onClick={() => flip(true)}
					>
						<RotateCw aria-hidden="true" className="size-5" />
					</button>
					<Link
						href={`/equipos/${team.slug}`}
						aria-label={t("seeProfileLabel", { team: team.name })}
						className="tc-link font-card-title"
					>
						{t("seeProfile")}
					</Link>
					<div className="tc-fav">
						<FavoriteButton slug={team.slug} name={team.name} side="bottom" />
					</div>
				</div>
				{/* biome-ignore lint/a11y/noStaticElementInteractions: comodidad para mouse y tactil; con teclado se usa el boton de girar */}
				<div
					className="tc-face tc-back"
					aria-hidden={!flipped}
					inert={!flipped}
					onClick={(e) => {
						if (active && !(e.target as HTMLElement).closest("a,button"))
							flip(false);
					}}
				>
					<div className="tc-art tc-art-back">
						{crest ? <CrestMosaic crest={crest} /> : null}
					</div>
					<div className="tc-plate" />
					<div className="tc-tab" />
					<div className="tc-back-info">
						<p className="tc-name tc-name-back font-card-title">
							{carouselName(team.name)}
						</p>
						<span className="tc-rule" />
						<p className="tc-season font-card-mono">{seasonLabel}</p>
					</div>
					<button
						type="button"
						className="tc-flip"
						aria-pressed={flipped}
						aria-label={flipLabel}
						onClick={() => flip(false)}
					>
						<RotateCw aria-hidden="true" className="size-5" />
					</button>
				</div>
			</div>
		</div>
	);
}
