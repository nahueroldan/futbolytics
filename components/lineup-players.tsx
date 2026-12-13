"use client";

import { type CSSProperties, useEffect, useState } from "react";

/** Datos ya resueltos en el servidor (textos traducidos) de un titular de la cancha. */
export interface LineupCardData {
	id: string;
	/** Posicion en la cancha: `--x` ya con perspectiva, `--y` y `--s` (escala por fila). */
	x: number;
	y: number;
	s: number;
	/** Nombre accesible con la carta de frente: empieza con el texto visible del frente (dorsal, posicion, apellido) y sigue con todo el detalle. */
	label: string;
	/** Nombre accesible con la carta del dorso: empieza con el texto visible del dorso (la posicion) y sigue con todo el detalle. */
	labelBack: string;
	shirt: string;
	position: string;
	name: string;
	/** `font-stretch` (%) para que el apellido entre sin cortarse. */
	nameStretch: number;
}

export interface LineupPlayersProps {
	label: string;
	players: LineupCardData[];
	crest: string | null;
	/** Variables CSS de la camiseta: --jc-paint, --jc-ink, --jc-plate, --jc-edge. */
	vars: Record<`--${string}`, string>;
}

/**
 * Los 11 titulares como cartas que se dan vuelta. Frente: dorsal, posicion y
 * apellido centrados en el eje vertical de la carta. Dorso: solo el escudo del
 * club al centro y debajo la posicion. Cada carta es un <button aria-pressed>
 * cuyo aria-label lleva el detalle (nombre completo, goles, asistencias,
 * minutos y tarjetas) y empieza con el texto visible de la cara que se ve. Una sola carta volteada a la vez:
 * tocar otra, tocar afuera o Escape la devuelve al frente. Sin movimiento con
 * prefers-reduced-motion (el CSS cambia de cara de golpe).
 */
export function LineupPlayers({
	label,
	players,
	crest,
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
											<span className="pc-num num">{p.shirt}</span>{" "}
											<span className="pc-pos">{p.position}</span>{" "}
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
											{crest ? (
												// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
												<img
													src={crest}
													alt=""
													width={40}
													height={40}
													loading="lazy"
													decoding="async"
													className="pc-crest"
												/>
											) : null}{" "}
											<span className="pc-back-pos">{p.position}</span>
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
