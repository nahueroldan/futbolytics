import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import {
	bannerStyle,
	confetti,
	type Margin,
	type Particle,
} from "@/lib/ui/champion-banner";
import { CrestLink } from "./crest-link";
import { PlayWhenVisible } from "./play-when-visible";

/** Confeti y estrellas decorativos (aria-hidden). Todo sale de una semilla fija: el HTML estatico no cambia entre builds. */
function Confetti({ items }: { items: Particle[] }) {
	return (
		<span aria-hidden="true" className="cbanner-confetti">
			{items.map((p) => (
				<span
					key={`${p.x}-${p.y}`}
					className={`cp cp-${p.kind} cp-t${p.tone}`}
					style={
						{
							left: `${p.x}%`,
							top: `${p.y}%`,
							"--s": `${p.size}px`,
							"--r": `${p.rot}deg`,
							"--t": `${p.dur}s`,
							"--d": `${p.delay}s`,
							"--o": p.opacity,
						} as React.CSSProperties
					}
				/>
			))}
		</span>
	);
}

const PARTICLES = confetti();

/**
 * Banner del campeon de liga (art. 24.2): ancho completo, degradado diagonal
 * con los colores del escudo, bandas suaves, escudo grande con resplandor y los
 * puntos. Solo se muestra cuando `leagueChampion` devuelve campeon. Movimiento:
 * solo transform y opacity, en CSS; se pausa fuera de pantalla con una sola
 * IntersectionObserver (`PlayWhenVisible`) y queda estatico con
 * prefers-reduced-motion. El nombre va como texto para lectores y en el
 * tooltip del escudo.
 */
export function ChampionBanner({
	season,
	team,
	points,
	played,
	margin,
}: {
	season: string;
	team: TeamRef;
	points: number;
	played: number;
	margin: Margin | null;
}) {
	const t = useTranslations("Home");
	const crest = getCrestSrc(team.slug);
	const style = bannerStyle(crest ? getTeamColors(team.slug).colors : null);
	return (
		<section
			aria-labelledby="champion-title"
			className="cbanner"
			style={
				{
					background: style.background,
					"--cb-fg": style.color,
					"--cb-plate": style.plate ?? "transparent",
				} as React.CSSProperties
			}
		>
			<Confetti items={PARTICLES} />
			<div className="cbanner-inner">
				<h3 id="champion-title" className="cbanner-label">
					<span aria-hidden="true" className="cbanner-badge">
						<Trophy className="size-5" />
					</span>
					<span className="cbanner-title">{t("champion", { season })}</span>
				</h3>
				<span className="sr-only">{team.name}</span>
				<CrestLink
					href={`/equipos/${team.slug}`}
					name={team.name}
					className="cbanner-crest-link"
				>
					<span aria-hidden="true" className="cbanner-glow" />
					<span aria-hidden="true" className="cbanner-crest">
						{crest ? (
							// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
							<img
								src={getCrestHdSrc(team.slug) ?? crest}
								alt=""
								width={192}
								height={192}
								decoding="async"
								className="size-full object-contain"
							/>
						) : null}
					</span>
				</CrestLink>
				<div className="cbanner-stats">
					<p className="cbanner-pts">
						<span className="cbanner-num num">{points}</span>
						<span className="cbanner-unit">
							{t("championPoints", { n: points })}
						</span>
					</p>
					<p className="cbanner-sub">
						{t("championIn", { n: played })}
						{margin && margin.diff > 0 ? (
							<>
								<span aria-hidden="true" className="cbanner-dot">
									·
								</span>
								<span>
									{t("championAhead", {
										n: margin.diff,
										team: margin.rival.name,
									})}
								</span>
							</>
						) : null}
					</p>
				</div>
			</div>
			<PlayWhenVisible />
		</section>
	);
}
