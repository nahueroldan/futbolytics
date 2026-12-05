"use client";

import { type CSSProperties, useEffect, useState } from "react";
import { MatchStatIcons } from "./match-stat-icons";

/** Datos ya resueltos en el servidor (textos traducidos) de un titular de la cancha. */
export interface LineupCardData {
	id: string;
	/** Posicion en la cancha: `--x` ya con perspectiva, `--y` y `--s` (escala por fila). */
	x: number;
	y: number;
	s: number;
	/** Nombre accesible con TODO lo del dorso (nombre, posicion, dorsal, stats, minutos). */
	label: string;
	/** Nombre accesible con la carta del dorso: empieza con el texto visible del dorso. */
	labelBack: string;
	shirt: string;
	position: string;
	name: string;
	/** `font-stretch` (%) para que el apellido entre sin cortarse. */
	nameStretch: number;
	fullName: string;
	fullStretch: number;
	goals: number;
	assists: number;
	minutes: string;
	yellowCards: number;
	redCards: number;
}

export interface LineupPlayersProps {
	label: string;
	players: LineupCardData[];
	crest: string | null;
	statLabels: { goals: string; assists: string; minutes: string };
	/** Variables CSS de la camiseta: --jc-paint, --jc-ink, --jc-plate, --jc-edge. */
	vars: Record<`--${string}`, string>;
}

/**
 * Los 11 titulares como cartas que se dan vuelta. Frente limpio (dorsal,
 * posicion, iniciales y apellido); dorso con el resto (escudo del club, nombre
 * completo, G, A, minutos y tarjetas). Cada carta es un <button aria-pressed>
 * cuyo aria-label ya incluye lo del dorso. Una sola carta volteada a la vez:
 * tocar otra, tocar afuera o Escape la devuelve al frente. Sin movimiento con
 * prefers-reduced-motion (el CSS cambia de cara de golpe).
 */
export function LineupPlayers({
	label,
	players,
	crest,
	statLabels,
	vars,
}: LineupPlayersProps) {
	const [open, setOpen] = useState<string | null>(null);

	useEffect(() => {
		if (open === null) return;
		const onPointerDown = (e: PointerEvent) => {
			const target = e.target;
			if (target instanceof Element && target.closest(".pc")) return;
			setOpen(null);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setOpen(null);
		};
		document.addEventListener("pointerdown", onPointerDown);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	return (
		<ol
			className="pitch-players"
			aria-label={label}
			style={vars as CSSProperties}
		>
			{players.map((p) => {
				const flipped = open === p.id;
				const style = {
					"--x": p.x,
					"--y": p.y,
					"--s": p.s,
				} as CSSProperties;
				const stats = [
					{ key: "g", value: p.goals, label: statLabels.goals },
					{ key: "a", value: p.assists, label: statLabels.assists },
				];
				return (
					<li key={p.id} className="pp" style={style}>
						<button
							type="button"
							className="pc"
							data-flipped={flipped ? "true" : "false"}
							aria-pressed={flipped}
							aria-label={flipped ? p.labelBack : p.label}
							onClick={() => setOpen(flipped ? null : p.id)}
						>
							<span aria-hidden="true" className="pc-tilt">
								<span className="pc-edge" />
								<span className="pc-inner">
									<span className="pc-face pc-front">
										<span className="pc-body">
											<span className="pc-top">
												<span className="pc-num num">{p.shirt}</span>{" "}
												<span className="pc-pos">{p.position}</span>
											</span>{" "}
											<span
												className="pc-name"
												style={{ fontStretch: `${p.nameStretch}%` }}
											>
												{p.name}
											</span>
										</span>
									</span>
									<span className="pc-face pc-back">
										<span className="pc-body">
											<span className="pc-head">
												{crest ? (
													// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
													<img
														src={crest}
														alt=""
														width={16}
														height={16}
														loading="lazy"
														decoding="async"
														className="pc-crest"
													/>
												) : null}
												<span className="pc-min num">
													{p.minutes}
													{p.minutes === "—" ? "" : statLabels.minutes}
												</span>
											</span>{" "}
											<span
												className="pc-full"
												style={{ fontStretch: `${p.fullStretch}%` }}
											>
												{p.fullName}
											</span>{" "}
											<span className="pc-stats">
												{stats.map((st) => (
													<span key={st.key} className="pc-stat">
														<span className="pc-stat-v num">{st.value}</span>{" "}
														<span className="pc-stat-l">{st.label}</span>{" "}
													</span>
												))}{" "}
												<MatchStatIcons
													goals={0}
													assists={0}
													yellowCards={p.yellowCards}
													redCards={p.redCards}
												/>
											</span>
										</span>
									</span>
								</span>
							</span>
						</button>
					</li>
				);
			})}
		</ol>
	);
}
