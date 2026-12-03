import { Star, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Margin } from "@/lib/analytics/champion";
import type { TeamRef } from "@/lib/data/types";
import { BannerCard } from "./banner-card";

/**
 * Confeti minimo y fijo (8 piezas alrededor del escudo, sin azar: el HTML
 * estatico no cambia). `x` e `y` en %, `s` lado en px, `r` giro inicial, `t`
 * duracion del ciclo en s y `d` desfase negativo. Solo transform y opacity.
 */
const PIECES = [
	{ x: 14, y: 12, s: 9, r: 20, t: 9, d: -2, k: "rect", c: 0 },
	{ x: 84, y: 14, s: 11, r: 10, t: 10, d: -7, k: "star", c: 0 },
	{ x: 9, y: 46, s: 8, r: 70, t: 11, d: -5, k: "star", c: 1 },
	{ x: 92, y: 44, s: 9, r: 95, t: 12, d: -9, k: "rect", c: 2 },
	{ x: 17, y: 84, s: 8, r: 140, t: 8, d: -1, k: "rect", c: 2 },
	{ x: 80, y: 86, s: 10, r: 30, t: 9, d: -4, k: "star", c: 1 },
	{ x: 50, y: 7, s: 8, r: 120, t: 10, d: -6, k: "rect", c: 1 },
	{ x: 50, y: 93, s: 7, r: 50, t: 11, d: -3, k: "star", c: 0 },
] as const;

function Confetti() {
	return (
		<span aria-hidden="true" className="ccard-confetti">
			{PIECES.map((p) => (
				<span
					key={`${p.x}-${p.y}`}
					className={`ccp ccp-${p.k} ccp-c${p.c}`}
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
 * Banner principal del inicio: campeon de liga (art. 24.2, trofeo y confeti
 * minimo) o, sin campeon, lider de la tabla anual (estrella, sin confeti).
 * Banner vertical protagonista (`BannerCard`, variante hero); el titulo es la
 * frase grande en Anton.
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
	return (
		<BannerCard
			variant="hero"
			title={label}
			titleId={champion ? "champion-title" : "annual-title"}
			icon={champion ? Trophy : Star}
			iconFilled={!champion}
			team={team}
			points={points}
			unit={t("championPoints", { n: points })}
			champion={champion}
			confetti={champion ? <Confetti /> : null}
			detail={
				<>
					{t("championIn", { n: played })}
					{margin && margin.diff > 0 ? (
						<>
							<span aria-hidden="true"> · </span>
							{t("championAhead", { n: margin.diff, team: margin.rival.name })}
						</>
					) : null}
				</>
			}
		/>
	);
}
