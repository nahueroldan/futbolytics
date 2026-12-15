import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import {
	CompetitionHome,
	competitionHomeMetadata,
} from "@/components/competition-home";
import {
	competitionKey,
	DEFAULT_COMPETITION_KEY,
	routeCompetition,
} from "@/lib/competitions";

export const revalidate = 21600;

type Props = {
	params: Promise<{ locale: string; scope: string; comp: string }>;
};

/**
 * Inicio de una competencia: `/{locale}/{scope}/{comp}`. La competencia por
 * defecto (la LPF) tiene su inicio en `/{locale}` y su raiz redirige alli
 * (`next.config.ts`; este `redirect` es el respaldo): una sola URL por inicio.
 * Scope/comp inexistente o `preview`: 404 (el layout y `routeCompetition`).
 */
export function generateStaticParams({
	params,
}: {
	params: { scope: string; comp: string };
}) {
	// El layout ya genera (scope, comp) de cada competencia `live`; la por defecto no tiene pagina propia.
	return `${params.scope}/${params.comp}` === DEFAULT_COMPETITION_KEY
		? []
		: [{}];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp } = await params;
	const found = routeCompetition(scope, comp);
	if (!found) return {};
	return competitionHomeMetadata(locale, found);
}

export default async function CompetitionHomePage({ params }: Props) {
	const { locale, scope, comp } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp);
	if (!found) notFound();
	if (competitionKey(found) === DEFAULT_COMPETITION_KEY) redirect(`/${locale}`);
	return <CompetitionHome competition={found} />;
}
