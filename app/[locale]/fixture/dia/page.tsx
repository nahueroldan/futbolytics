import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PillNav } from "@/components/pill-nav";
import { TodayRedirect } from "@/components/today-redirect";
import { getFixtureDays, getLastSuccessfulSync } from "@/lib/data";
import { argentinaDayKey, resolveToday } from "@/lib/fixture/days";
import { fixtureViewItems } from "@/lib/fixture/views";
import { routing } from "@/lib/i18n";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
	return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("fixtureDayTitle"),
		description: t("fixtureDayDescription"),
	};
}

/** Entrada a la vista por dia: el cliente resuelve "hoy" y redirige. */
export default async function FixtureDayIndexPage({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Fixture");
	const [days, syncedAt] = await Promise.all([
		getFixtureDays(),
		getLastSuccessfulSync(),
	]);
	// Respaldo sin JS: el dia con la fecha mas reciente al generar la pagina.
	const fallback = resolveToday(days, argentinaDayKey());

	return (
		<>
			<PageHeader title={t("title")} lead={t("lead")} syncedAt={syncedAt} />
			<div className="space-y-5">
				<PillNav
					label={t("viewLabel")}
					items={fixtureViewItems("day", t("viewRound"), t("viewDay"))}
				/>
				{fallback ? (
					<TodayRedirect days={days} fallback={fallback} />
				) : (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				)}
			</div>
		</>
	);
}
