import { Star, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Margin } from "@/lib/analytics/champion";
import type { TeamRef } from "@/lib/data/types";
import { SummaryCard } from "./summary-card";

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
 * Campeon de liga (art. 24.2, trofeo y confeti minimo) o, sin campeon, lider de
 * la tabla anual (estrella, sin confeti). Usa el sistema de diseno del versus
 * (`SummaryCard`): ancho completo, zona de color con el escudo y franja neutra.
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
		<SummaryCard
			label={label}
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
