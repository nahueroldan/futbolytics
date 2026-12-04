import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PendingPage } from "@/components/pending-page";
import { competitionKey, compHref, routeCompetition } from "@/lib/competitions";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = {
	params: Promise<{ locale: string; scope: string; comp: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp } = await params;
	const found = routeCompetition(scope, comp, "promedios");
	if (!found) return {};
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("promediosTitle"),
		description: t("promediosDescription"),
		alternates: seoAlternates(
			locale,
			compHref(competitionKey(found), "promedios"),
		),
	};
}

export default async function Page({ params }: Props) {
	const { locale, scope, comp } = await params;
	setRequestLocale(locale);
	if (!routeCompetition(scope, comp, "promedios")) notFound();
	const t = await getTranslations("Averages");
	return (
		<PendingPage
			title={t("title")}
			status={t("status")}
			body={
				<>
					<p>{t("body")}</p>
					<p>{t("promise")}</p>
				</>
			}
		/>
	);
}
