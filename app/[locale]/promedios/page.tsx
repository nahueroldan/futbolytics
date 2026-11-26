import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PendingPage } from "@/components/pending-page";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("promediosTitle"),
		description: t("promediosDescription"),
		alternates: seoAlternates(locale, "/promedios"),
	};
}

export default async function Page({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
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
