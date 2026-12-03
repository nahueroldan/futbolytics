"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n";
import { useCompetition } from "./competition-provider";

/**
 * Marca del encabezado: la competencia elegida (emblema y nombre) y enlace al
 * inicio. Ya no hay logo del sitio. El HTML estatico trae la competencia por
 * defecto; el cliente solo cambia si la seleccion guardada difiere.
 */
export function CompetitionBadge() {
	const locale = useLocale() === "en" ? "en" : "es";
	const t = useTranslations("Nav");
	const { competition } = useCompetition();
	if (!competition) return null;
	return (
		<Link
			href="/"
			className="brand-link on-dark min-w-0 gap-3 no-underline"
			aria-label={t("homeLink", { competition: competition.name[locale] })}
		>
			<Image
				src={competition.logo}
				alt=""
				width={competition.logoWidth}
				height={competition.logoHeight}
				priority
				unoptimized
				className="h-9 w-auto shrink-0"
			/>
			<span className="min-w-0 truncate text-base font-bold text-chalk sm:text-lg">
				{competition.name[locale]}
			</span>
		</Link>
	);
}
