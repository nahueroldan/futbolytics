import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PendingPage } from "@/components/pending-page";
import { getLastSuccessfulSync } from "@/lib/data";
import { FEATURES } from "@/lib/features";
import { Link } from "@/lib/i18n";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	if (!FEATURES.simulator) return {};
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return { title: t("simuladorTitle"), description: t("simuladorDescription") };
}

export default async function Page({ params }: Props) {
	if (!FEATURES.simulator) notFound();
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Simulator");
	const syncedAt = await getLastSuccessfulSync();
	return (
		<PendingPage
			title={t("title")}
			status={t("status")}
			syncedAt={syncedAt}
			body={
				<>
					<p>{t("body")}</p>
					<p>{t("promise")}</p>
				</>
			}
			next={
				<p>
					{t("seeMore")}{" "}
					<Link
						href="/metodologia"
						className="font-semibold text-ink underline"
					>
						{t("methodologyLink")}
					</Link>
				</p>
			}
		/>
	);
}
