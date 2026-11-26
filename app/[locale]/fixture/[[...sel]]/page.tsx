import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FixtureList } from "@/components/fixture-list";
import { MatchCardGrid } from "@/components/match-card";
import { PillNav } from "@/components/pill-nav";
import { playoffStage } from "@/lib/analytics/matches";
import {
	getFixtureIndex,
	getMatchEvents,
	getRoundMatches,
	getSeasonContext,
} from "@/lib/data";
import { fixtureViewItems } from "@/lib/fixture/views";
import { dayKey, formatLongDay } from "@/lib/format";
import { routing } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";
import { joinPath, seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; sel?: string[] }> };

export async function generateStaticParams() {
	const index = await getFixtureIndex();
	const sels = [
		[],
		...index.flatMap((p) => p.rounds.map((r) => [p.slug, String(r)])),
	];
	return routing.locales.flatMap((locale) =>
		sels.map((sel) => ({ locale, sel })),
	);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, sel } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("fixtureTitle"),
		description: t("fixtureDescription"),
		alternates: seoAlternates(locale, `/fixture${joinPath(sel)}`),
	};
}

export default async function FixturePage({ params }: Props) {
	const { locale, sel } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Fixture");
	const tPhase = await getTranslations("Phase");
	const tStage = await getTranslations("Stage");

	const [ctx, index] = await Promise.all([
		getSeasonContext(),
		getFixtureIndex(),
	]);

	if (!ctx || index.length === 0) {
		return (
			<>
				<h1 className="sr-only">{t("title")}</h1>
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const phaseSlug = sel?.[0] ?? ctx.currentPhase.slug;
	const phaseIdx = index.find((p) => p.slug === phaseSlug);
	if (!phaseIdx || (sel && sel.length > 2)) notFound();
	const round = sel?.[1] ? Number(sel[1]) : phaseIdx.defaultRound;
	if (!phaseIdx.rounds.includes(round)) notFound();

	const phase = ctx.phases.find((p) => p.slug === phaseSlug);
	const isPlayoff = phase?.kind === "playoff";
	const matches = await getRoundMatches(phaseSlug, round);
	const events = await getMatchEvents(
		matches.filter((m) => m.status === "finished").map((m) => m.id),
	);

	const stageName = (r: number) =>
		isPlayoff
			? playoffStage(r)
				? tStage(playoffStage(r) as string)
				: t("round", { n: r })
			: t("round", { n: r });

	const phaseItems = ctx.phases.map((p) => ({
		href: `/fixture/${p.slug}`,
		label: phaseLabel(tPhase, p.slug, p.name),
		current: p.slug === phaseSlug,
	}));
	const roundItems = phaseIdx.rounds.map((r) => ({
		href: `/fixture/${phaseSlug}/${r}`,
		label: isPlayoff ? stageName(r) : String(r),
		current: r === round,
	}));

	// Los programados van como tarjetas destacadas; el resto, en filas.
	const scheduled = matches.filter((m) => m.status === "scheduled");
	const groups = new Map<string, typeof matches>();
	for (const m of matches.filter((x) => x.status !== "scheduled")) {
		const k = dayKey(m.date);
		groups.set(k, [...(groups.get(k) ?? []), m]);
	}

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-5">
				<PillNav
					label={t("viewLabel")}
					items={fixtureViewItems("round", t("viewRound"), t("viewDay"))}
				/>
				<PillNav label={t("phasesLabel")} items={phaseItems} />
				<PillNav
					label={isPlayoff ? t("stagesLabel") : t("roundsLabel")}
					items={roundItems}
				/>
				<h2 className="display t-h2">
					{phaseLabel(tPhase, phaseSlug, phase?.name ?? phaseSlug)}
					<span className="ml-3 text-2xl text-muted">{stageName(round)}</span>
				</h2>
				{matches.length === 0 ? (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				) : (
					<FixtureList
						events={events}
						featured={<MatchCardGrid matches={scheduled} />}
						featuredCount={scheduled.length}
						groups={[...groups].map(([k, list]) => ({
							key: k,
							title: formatLongDay(list[0].date, locale),
							matches: list.map((match) => ({ match })),
						}))}
					/>
				)}
			</div>
		</>
	);
}
