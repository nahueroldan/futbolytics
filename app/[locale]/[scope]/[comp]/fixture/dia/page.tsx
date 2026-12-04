import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PillNav } from "@/components/pill-nav";
import { TodayRedirect } from "@/components/today-redirect";
import { competitionKey, compHref, routeCompetition } from "@/lib/competitions";
import { getFixtureDays } from "@/lib/data";
import { argentinaDayKey, resolveToday } from "@/lib/fixture/days";
import { fixtureViewItems } from "@/lib/fixture/views";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = {
	params: Promise<{ locale: string; scope: string; comp: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp } = await params;
	const found = routeCompetition(scope, comp, "fixture");
	if (!found) return {};
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("fixtureDayTitle"),
		description: t("fixtureDayDescription"),
		alternates: seoAlternates(
			locale,
			compHref(competitionKey(found), "fixture", "dia"),
		),
	};
}

/** Entrada a la vista por dia: el cliente resuelve "hoy" y redirige. */
export default async function FixtureDayIndexPage({ params }: Props) {
	const { locale, scope, comp } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp, "fixture");
	if (!found) notFound();
	const compKey = competitionKey(found);
	const t = await getTranslations("Fixture");
	const days = await getFixtureDays(compKey);
	// Respaldo sin JS: el dia con la fecha mas reciente al generar la pagina.
	const fallback = resolveToday(days, argentinaDayKey());

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-5">
				<PillNav
					label={t("viewLabel")}
					items={fixtureViewItems(compKey, "day", t("viewRound"), t("viewDay"))}
				/>
				{fallback ? (
					<TodayRedirect days={days} fallback={fallback} compKey={compKey} />
				) : (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				)}
			</div>
		</>
	);
}
