"use client";

import { useLocale, useTranslations } from "next-intl";
import { competitionKey, compHomeHref } from "@/lib/competitions";
import { Link } from "@/lib/i18n";
import { CompetitionLogo } from "./competition-logo";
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
			href={compHomeHref(competitionKey(competition))}
			className="brand-link on-dark min-w-0 gap-3 no-underline"
			aria-label={t("homeLink", { competition: competition.name[locale] })}
		>
			<CompetitionLogo
				competition={competition}
				surface="bar"
				priority
				className="h-9 w-auto shrink-0"
			/>
			<span className="min-w-0 truncate text-base font-bold text-chalk sm:text-lg">
				{competition.name[locale]}
			</span>
		</Link>
	);
}
