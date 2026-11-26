"use client";

import Image from "next/image";
import { useLocale } from "next-intl";
import { useCompetition } from "./competition-provider";

/**
 * Titulo (h1) de la competencia elegida con su logo. El HTML estatico trae la
 * competencia por defecto; el cliente solo cambia si la seleccion difiere.
 */
export function CompetitionHeading() {
	const locale = useLocale() === "en" ? "en" : "es";
	const { competition } = useCompetition();
	if (!competition) return null;
	return (
		<div className="flex items-center gap-4 sm:gap-5">
			<Image
				src={competition.logo}
				alt=""
				width={competition.logoWidth}
				height={competition.logoHeight}
				priority
				unoptimized
				className="h-16 w-auto shrink-0 sm:h-20"
			/>
			<h1 className="display t-hero min-w-0 text-balance">
				{competition.name[locale]}
			</h1>
		</div>
	);
}
