"use client";

import { RotateCw } from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { cn } from "@/lib/utils";
import { PlayWhenVisible } from "./play-when-visible";

/** Debe coincidir con el `max-width` del bloque movil de `.bn-flip` en globals.css. */
const MOBILE = "(max-width: 639px)";

/**
 * Cascara con giro (rotateY 180) de un banner del inicio, solo en movil
 * (<640px). En escritorio el CSS aplana las caras (`display: contents`) y el
 * banner es el de siempre: la cara trasera queda `display: none`, asi que un
 * lector de pantalla nunca ve el contenido duplicado. Frente y dorso llegan ya
 * armados desde el servidor (`BannerCard`). La cara que no se ve queda
 * `inert` y `aria-hidden`. Un boton real (44px, `aria-pressed`) gira para
 * teclado y lector; tocar la carta fuera de un enlace o boton tambien gira.
 */
export function BannerFlip({
	className,
	style,
	label,
	champion,
	open,
	close,
	front,
	back,
}: {
	className: string;
	style: CSSProperties;
	/** Nombre accesible de la carta (el titulo completo). */
	label: string;
	champion: boolean;
	/** Etiqueta del boton del frente ("Ver datos de X"). */
	open: string;
	/** Etiqueta del boton del dorso ("Volver"). */
	close: string;
	front: ReactNode;
	back: ReactNode;
}) {
	const [flipped, setFlipped] = useState(false);
	const root = useRef<HTMLElement>(null);
	// El giro lo hace el usuario: el foco pasa al boton de la cara que queda
	// visible (la otra queda inert y el foco se perderia en el body).
	const moveFocus = useRef(false);
	const flip = (next: boolean) => {
		// En escritorio no hay dorso: tocar la carta no hace nada.
		if (next && !window.matchMedia(MOBILE).matches) return;
		moveFocus.current = true;
		setFlipped(next);
	};
	useEffect(() => {
		if (!moveFocus.current) return;
		moveFocus.current = false;
		root.current
			?.querySelector<HTMLElement>(
				flipped ? ".bn-back .bn-flip-btn" : ".bn-front .bn-flip-btn",
			)
			?.focus({ preventScroll: true });
	}, [flipped]);
	// Al pasar a escritorio con la carta girada vuelve al frente (si no, el frente seguiria inert).
	useEffect(() => {
		const mq = window.matchMedia(MOBILE);
		const onChange = () => {
			if (!mq.matches) setFlipped(false);
		};
		mq.addEventListener("change", onChange);
		return () => mq.removeEventListener("change", onChange);
	}, []);

	return (
		<section
			ref={root}
			aria-label={label}
			className={cn(className, "bn-flip")}
			data-champion={champion ? "true" : undefined}
			data-flipped={flipped}
			style={style}
			onKeyDown={(e) => {
				if (e.key === "Escape" && flipped) {
					e.preventDefault();
					e.stopPropagation();
					flip(false);
				}
			}}
		>
			<div className="bn-inner">
				<div
					className="bn-face bn-front"
					aria-hidden={flipped}
					inert={flipped}
					onClick={(e) => {
						if (!(e.target as HTMLElement).closest("a,button")) flip(true);
					}}
				>
					{front}
					<button
						type="button"
						className="bn-flip-btn"
						aria-pressed={false}
						aria-label={open}
						onClick={() => flip(true)}
					>
						<RotateCw aria-hidden="true" className="size-5" />
					</button>
				</div>
				<div
					className="bn-face bn-back"
					aria-hidden={!flipped}
					inert={!flipped}
					onClick={(e) => {
						if (!(e.target as HTMLElement).closest("a,button")) flip(false);
					}}
				>
					{back}
					<button
						type="button"
						className="bn-flip-btn"
						aria-pressed={true}
						aria-label={close}
						onClick={() => flip(false)}
					>
						<RotateCw aria-hidden="true" className="size-5" />
					</button>
				</div>
			</div>
			{champion ? <PlayWhenVisible /> : null}
		</section>
	);
}
