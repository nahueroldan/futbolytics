// biome-ignore-all lint/a11y/noNoninteractiveTabindex: region con scroll horizontal, accesible por teclado
"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * Marco de una tabla: borde oscuro fino con radio sutil (mismo lenguaje que las
 * cartas) y una region con scroll horizontal accesible por teclado. Cuando queda
 * contenido a la derecha dibuja una sombra en el borde (atributo `data-end`,
 * escrito sin re-render). `footer` es la placa inferior opcional (leyenda).
 */
export function ScrollFrame({
	label,
	children,
	footer,
}: {
	label: string;
	children: ReactNode;
	footer?: ReactNode;
}) {
	const view = useRef<HTMLDivElement>(null);
	const scroller = useRef<HTMLElement>(null);

	useEffect(() => {
		const el = scroller.current;
		const v = view.current;
		if (!el || !v) return;
		const update = () => {
			const hidden = el.scrollWidth - el.clientWidth - el.scrollLeft;
			v.dataset.end = String(hidden > 1);
		};
		update();
		el.addEventListener("scroll", update, { passive: true });
		const ro = new ResizeObserver(update);
		ro.observe(el);
		if (el.firstElementChild) ro.observe(el.firstElementChild);
		return () => {
			el.removeEventListener("scroll", update);
			ro.disconnect();
		};
	}, []);

	return (
		<div className="tbl">
			<div ref={view} className="tbl-view">
				<section
					ref={scroller}
					aria-label={label}
					tabIndex={0}
					className="tbl-scroll"
				>
					{children}
				</section>
			</div>
			{footer}
		</div>
	);
}
