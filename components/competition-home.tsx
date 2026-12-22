import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
	type Competition,
	competitionKey,
	compHomeHref,
	DEFAULT_COMPETITION_KEY,
} from "@/lib/competitions";
import { seoAlternates } from "@/lib/seo";
import { homeFormatOf } from "@/lib/ui/home-format";
import { CupHome } from "./cup-home";
import { LeagueHome } from "./league-home";

/**
 * Inicio de una competencia: elige el componente por FORMATO (`homeFormatOf`),
 * no por competencia. Lo usan `app/[locale]/page.tsx` (la competencia por
 * defecto) y `app/[locale]/[scope]/[comp]/page.tsx` (las demas). Sumar una liga
 * con el mismo formato no toca esta pagina ni sus rutas.
 */
export function CompetitionHome({ competition }: { competition: Competition }) {
	return homeFormatOf(competition) !== "league-with-playoffs" ? (
		<CupHome competition={competition} />
	) : (
		<LeagueHome competition={competition} />
	);
}

/**
 * Title, description, canonical y hreflang del inicio de una competencia. El
 * de la competencia por defecto es el de siempre (`/{locale}`); el de las demas
 * lleva su nombre y su propia URL (`/{locale}/{scope}/{comp}`).
 */
export async function competitionHomeMetadata(
	locale: string,
	competition: Competition,
): Promise<Metadata> {
	const t = await getTranslations({ locale, namespace: "Meta" });
	const key = competitionKey(competition);
	const path = compHomeHref(key) === "/" ? "" : compHomeHref(key);
	if (key === DEFAULT_COMPETITION_KEY) {
		return {
			title: t("homeTitle"),
			description: t("homeDescription"),
			alternates: seoAlternates(locale, path),
		};
	}
	const values = {
		competition: competition.name[locale === "en" ? "en" : "es"],
	};
	return {
		title: t("cupHomeTitle", values),
		description: t("cupHomeDescription", values),
		alternates: seoAlternates(locale, path),
	};
}
