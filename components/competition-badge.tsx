"use client";

import Image from "next/image";
import { useLocale } from "next-intl";
import { useCompetition } from "./competition-provider";

/**
 * Competencia elegida (emblema y nombre) en el encabezado, junto al logo del
 * sitio. El HTML estatico trae la competencia por defecto; el cliente solo
 * cambia si la seleccion guardada difiere. El nombre se oculta en pantallas
 * muy angostas para no apretar el menu.
 */
export function CompetitionBadge() {
	const locale = useLocale() === "en" ? "en" : "es";
	const { competition } = useCompetition();
	if (!competition) return null;
	return (
		<span className="flex min-w-0 items-center gap-2 border-l border-white/20 pl-3 text-chalk">
			<Image
				src={competition.logo}
				alt=""
				width={competition.logoWidth}
				height={competition.logoHeight}
				unoptimized
				className="h-8 w-auto shrink-0"
			/>
			<span className="hidden min-w-0 truncate text-sm font-bold sm:block">
				{competition.name[locale]}
			</span>
		</span>
	);
}
