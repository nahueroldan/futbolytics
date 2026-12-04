import { Footprints, Goal } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Goles, asistencias y tarjetas de un jugador en un partido, como iconos chicos
 * con el numero cuando es mayor que 1. Es decorativo (`aria-hidden`): el texto
 * equivalente va en el `aria-label` o en un `sr-only` del contenedor. Pensado
 * para ir sobre la placa oscura (#1a1a1a): iconos blancos, tarjetas amarilla y roja.
 */
export function MatchStatIcons({
	goals,
	assists,
	yellowCards,
	redCards,
}: {
	goals: number;
	assists: number;
	yellowCards: number;
	redCards: number;
}) {
	const items: { key: string; n: number; icon: ReactNode }[] = [
		{
			key: "g",
			n: goals,
			icon: <Goal aria-hidden="true" className="size-3.5 shrink-0" />,
		},
		{
			key: "a",
			n: assists,
			icon: <Footprints aria-hidden="true" className="size-3.5 shrink-0" />,
		},
		{
			key: "y",
			n: yellowCards,
			icon: <span className="mcard-card mcard-card-yellow" />,
		},
		{
			key: "r",
			n: redCards,
			icon: <span className="mcard-card mcard-card-red" />,
		},
	];
	const shown = items.filter((i) => i.n > 0);
	if (shown.length === 0) return null;
	return (
		<span aria-hidden="true" className="mstats">
			{shown.map((i) => (
				<span key={i.key} className="mstats-item">
					{i.icon}
					{i.n > 1 ? <span className="num">{i.n}</span> : null}
				</span>
			))}
		</span>
	);
}
