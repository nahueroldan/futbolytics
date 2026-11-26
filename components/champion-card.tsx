import { Star, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Margin } from "@/lib/analytics/champion";
import type { TeamRef } from "@/lib/data/types";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { cardPaint } from "@/lib/ui/card-paint";
import { CrestLink } from "./crest-link";
import { PlayWhenVisible } from "./play-when-visible";

/**
 * Confeti minimo y fijo (10 piezas en los bordes (4 solo desde 640 px), sin azar: el HTML estatico no
 * cambia). `x` e `y` en %, `s` lado en px, `r` giro inicial, `t` duracion del
 * ciclo en s y `d` desfase negativo. Solo transform y opacity.
 */
const PIECES = [
	{ x: 55, y: 9, s: 9, r: 20, t: 9, d: -2, k: "rect", c: 0 },
	{ x: 63, y: 84, s: 8, r: 70, t: 11, d: -5, k: "star", c: 1 },
	{ x: 72, y: 12, s: 11, r: 10, t: 10, d: -7, k: "star", c: 0 },
	{ x: 80, y: 88, s: 9, r: 140, t: 8, d: -1, k: "rect", c: 2 },
	{ x: 88, y: 8, s: 8, r: 95, t: 12, d: -9, k: "rect", c: 1 },
	{ x: 95, y: 22, s: 10, r: 30, t: 9, d: -4, k: "star", c: 2 },
	{ x: 96, y: 78, s: 8, r: 120, t: 10, d: -6, k: "rect", c: 0 },
	{ x: 48, y: 90, s: 7, r: 50, t: 11, d: -3, k: "star", c: 1 },
	{ x: 91, y: 52, s: 7, r: 80, t: 10, d: -8, k: "rect", c: 2 },
	{ x: 74, y: 52, s: 8, r: 15, t: 12, d: -10, k: "star", c: 0 },
] as const;

function Confetti() {
	return (
		<span aria-hidden="true" className="ccard-confetti">
			{PIECES.map((p) => (
				<span
					key={`${p.x}-${p.y}`}
					className={`ccp ccp-${p.k} ccp-c${p.c}${p.x < 72 ? " ccp-wide" : ""}`}
					style={
						{
							left: `${p.x}%`,
							top: `${p.y}%`,
							"--s": `${p.s}px`,
							"--r": `${p.r}deg`,
							"--t": `${p.t}s`,
							"--d": `${p.d}s`,
						} as React.CSSProperties
					}
				/>
			))}
		</span>
	);
}

/**
 * Tarjeta compacta de ancho completo: campeon de liga (art. 24.2, trofeo y
 * confeti minimo) o, sin campeon, lider de la tabla anual (estrella, sin
 * confeti). Fondo en diagonal con los colores del escudo: el extremo del texto
 * se oscurece o aclara hasta AA (`cardPaint`), sin placa ni recuadro; el
 * extremo del escudo queda con el color vivo. A la derecha, el escudo HD con
 * resplandor (opacity) y flotacion leve (transform). Pausa fuera de pantalla
 * con una IntersectionObserver y queda estatica con prefers-reduced-motion. El
 * nombre va como texto para lectores y en el tooltip del escudo.
 */
export function ChampionCard({
	champion,
	label,
	team,
	points,
	played,
	margin,
}: {
	champion: boolean;
	label: string;
	team: TeamRef;
	points: number;
	played: number;
	margin: Margin | null;
}) {
	const t = useTranslations("Home");
	const crest = getCrestSrc(team.slug);
	const paint = cardPaint(crest ? getTeamColors(team.slug).colors : null);
	const Icon = champion ? Trophy : Star;
	const titleId = champion ? "champion-title" : "annual-title";
	return (
		<section
			aria-labelledby={titleId}
			className="ccard"
			data-edge={paint.edge}
			data-champion={champion ? "true" : undefined}
			style={
				{
					background: paint.background,
					"--cc-fg": paint.color,
					"--cc-halo": paint.halo,
				} as React.CSSProperties
			}
		>
			{champion ? <Confetti /> : null}
			<div className="ccard-body">
				<span aria-hidden="true" className="ccard-badge">
					<Icon className={champion ? "size-5" : "size-5 fill-current"} />
				</span>
				<div className="ccard-text">
					<h3 id={titleId} className="ccard-label">
						{label}
					</h3>
					<span className="sr-only">{team.name}</span>
					<p className="ccard-pts">
						<span className="ccard-num num">{points}</span>
						<span className="ccard-unit">
							{t("championPoints", { n: points })}
						</span>
					</p>
					<p className="ccard-sub">
						{t("championIn", { n: played })}
						{margin && margin.diff > 0 ? (
							<>
								<span aria-hidden="true" className="ccard-dot">
									·
								</span>
								{t("championAhead", {
									n: margin.diff,
									team: margin.rival.name,
								})}
							</>
						) : null}
					</p>
				</div>
			</div>
			<CrestLink
				href={`/equipos/${team.slug}`}
				name={team.name}
				className="ccard-crest-link"
			>
				<span aria-hidden="true" className="ccard-crest">
					{crest ? (
						// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
						<img
							src={getCrestHdSrc(team.slug) ?? crest}
							alt=""
							width={150}
							height={150}
							decoding="async"
							className="ccard-img"
						/>
					) : null}
				</span>
			</CrestLink>
			{champion ? <PlayWhenVisible /> : null}
		</section>
	);
}
