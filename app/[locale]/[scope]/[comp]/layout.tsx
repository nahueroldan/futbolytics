import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { getLiveCompetitions, routeCompetition } from "@/lib/competitions";

type Props = {
	children: ReactNode;
	params: Promise<{ locale: string; scope: string; comp: string }>;
};

/**
 * Layout de las rutas de competencia: `/{locale}/{scope}/{comp}/...`. Valida
 * (scope, comp) contra el catalogo: inexistente o no `live` (`preview`) da 404.
 * Hoy no hay mecanismo de previews; `routeCompetition` es el unico lugar donde
 * habilitarlo. `generateStaticParams` genera las paginas de cada competencia
 * `live` (los `generateStaticParams` de las secciones reciben estos params).
 * NO se fija `dynamicParams = false` a proposito: afectaria a todas las rutas
 * hijas y una fecha o fecha de fixture nueva (posterior al build) daria 404 en
 * vez de generarse bajo demanda (ISR). El 404 de scope/comp inexistentes lo da
 * el `notFound()` de abajo (y cada pagina valida lo mismo).
 */

export function generateStaticParams() {
	return getLiveCompetitions().map((c) => ({
		scope: c.scope,
		comp: c.slug,
	}));
}

export default async function CompetitionLayout({ children, params }: Props) {
	const { locale, scope, comp } = await params;
	setRequestLocale(locale);
	if (!routeCompetition(scope, comp)) notFound();
	return children;
}
