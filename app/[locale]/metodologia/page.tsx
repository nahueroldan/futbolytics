import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FreshnessBadge } from "@/components/freshness-badge";
import { REPO_URL } from "@/components/site-footer";
import { getLastSuccessfulSync } from "@/lib/data";
import { FEATURES } from "@/lib/features";
import { Link } from "@/lib/i18n";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	if (!FEATURES.methodology) return {};
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("methodologyTitle"),
		description: t("methodologyDescription"),
	};
}

const SECTIONS = [
	"sources",
	"points",
	"tables",
	"form",
	"updates",
	"missing",
	"contact",
] as const;

export default async function MethodologyPage({ params }: Props) {
	if (!FEATURES.methodology) notFound();
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Method");
	const syncedAt = await getLastSuccessfulSync();

	return (
		<article className="max-w-[68ch]">
			<h1 className="display text-5xl sm:text-7xl">{t("title")}</h1>
			<p className="mt-3 text-lg text-muted">{t("lead")}</p>
			<div className="mt-4">
				<FreshnessBadge syncedAt={syncedAt} />
			</div>
			<div className="mt-10 space-y-10">
				{SECTIONS.map((s) => (
					<section key={s} aria-labelledby={s} className="space-y-3">
						<h2 id={s} className="display text-3xl">
							{t(`${s}.heading`)}
						</h2>
						{(t.raw(`${s}.paragraphs`) as string[]).map((p) => (
							<p key={p} className="leading-relaxed">
								{p}
							</p>
						))}
						{s === "missing" ? (
							<ul className="list-disc space-y-1 pl-5">
								<li>
									<Link href="/promedios" className="font-semibold underline">
										{t("missing.averages")}
									</Link>
								</li>
								<li>
									<Link href="/simulador" className="font-semibold underline">
										{t("missing.simulator")}
									</Link>
								</li>
							</ul>
						) : null}
						{s === "contact" ? (
							<p>
								<a
									href={`${REPO_URL}/issues`}
									className="font-semibold underline"
								>
									{REPO_URL}/issues
								</a>
							</p>
						) : null}
					</section>
				))}
			</div>
		</article>
	);
}
