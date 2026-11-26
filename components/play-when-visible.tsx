"use client";

import { useEffect, useRef } from "react";

/**
 * Pausa las animaciones del contenedor cuando no esta en pantalla: UNA sola
 * IntersectionObserver que escribe `data-paused` en el elemento padre (el CSS
 * hace `animation-play-state: paused` con ese atributo). Sin JS las
 * animaciones corren igual; no hay trabajo por frame.
 */
export function PlayWhenVisible() {
	const ref = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const host = ref.current?.parentElement;
		if (!host || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver(([entry]) => {
			host.dataset.paused = entry.isIntersecting ? "false" : "true";
		});
		io.observe(host);
		return () => io.disconnect();
	}, []);
	return <span ref={ref} hidden aria-hidden="true" />;
}
