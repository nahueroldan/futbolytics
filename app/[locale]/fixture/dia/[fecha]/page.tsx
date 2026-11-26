import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DayNav } from "@/components/day-nav";
import { FixtureList } from "@/components/fixture-list";
import { MatchCardGrid } from "@/components/match-card";
import { PillNav } from "@/components/pill-nav";
import { playoffStage } from "@/lib/analytics/matches";
import {
	getDayMatches,
	getFixtureDays,
	getMatchEvents,
	getSeasonContext,
	type Match,
} from "@/lib/data";
import { adjacentDays, isDayKey } from "@/lib/fixture/days";
import { fixtureViewItems } from "@/lib/fixture/views";
import { formatDayKeyLong } from "@/lib/format";
import { routing } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; fecha: string }> };

export async function generateStaticParams() {
	const days = await getFixtureDays();
	return routing.locales.flatMap((locale) =>
		days.map((fecha) => ({ locale, fecha })),
	);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, fecha } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	if (!isDayKey(fecha)) return { title: t("fixtureDayTitle") };
	return {
		title: t("fixtureDayPageTitle", { day: formatDayKeyLong(fecha, locale) }),
		description: t("fixtureDayDescription"),
		alternates: seoAlternates(locale, `/fixture/dia/${fecha}`),
	};
}

export default async function FixtureDayPage({ params }: Props) {
	const { locale, fecha } = await params;
	setRequestLocale(locale);
	if (!isDayKey(fecha)) notFound();

	const days = await getFixtureDays();
	if (!days.includes(fecha)) notFound();

	const t = await getTranslations("Fixture");
	const tPhase = await getTranslations("Phase");
	const tStage = await getTranslations("Stage");
	const [ctx, matches] = await Promise.all([
		getSeasonContext(),
		getDayMatches(fecha),
	]);
	if (!ctx || matches.length === 0) notFound();
	const events = await getMatchEvents(
		matches.filter((m) => m.status === "finished").map((m) => m.id),
	);

	const stageOf = (m: Match) => {
		if (m.phaseKind === "playoff") {
			const s = playoffStage(m.round);
			if (s) return tStage(s);
		}
		return t("round", { n: m.round });
	};

	// Los programados van como tarjetas destacadas; el resto, en filas.
	const scheduled = matches.filter((m) => m.status === "scheduled");
	const byPhase = new Map<string, Match[]>();
	for (const m of matches.filter((x) => x.status !== "scheduled")) {
		byPhase.set(m.phaseSlug, [...(byPhase.get(m.phaseSlug) ?? []), m]);
	}
	const groups = ctx.phases
		.filter((p) => byPhase.has(p.slug))
		.map((p) => ({
			key: p.slug,
			title: phaseLabel(tPhase, p.slug, p.name),
			matches: (byPhase.get(p.slug) ?? []).map((match) => ({
				match,
				stage: stageOf(match),
			})),
		}));

	const { prev, next } = adjacentDays(days, fecha);

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-5">
				<PillNav
					label={t("viewLabel")}
					items={fixtureViewItems("day", t("viewRound"), t("viewDay"))}
				/>
				<DayNav days={days} current={fecha} prev={prev} next={next} />
				<FixtureList
					events={events}
					groups={groups}
					featured={<MatchCardGrid matches={scheduled} />}
					featuredCount={scheduled.length}
				/>
			</div>
		</>
	);
}
