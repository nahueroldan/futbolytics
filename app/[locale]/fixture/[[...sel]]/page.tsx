import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { MatchRow } from "@/components/match-row";
import { PageHeader } from "@/components/page-header";
import { PillNav } from "@/components/pill-nav";
import { playoffStage } from "@/lib/analytics/matches";
import {
	getFixtureIndex,
	getLastSuccessfulSync,
	getRoundMatches,
	getSeasonContext,
} from "@/lib/data";
import { dayKey, formatLongDay } from "@/lib/format";
import { routing } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";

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
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return { title: t("fixtureTitle"), description: t("fixtureDescription") };
}

export default async function FixturePage({ params }: Props) {
	const { locale, sel } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Fixture");
	const tPhase = await getTranslations("Phase");
	const tStage = await getTranslations("Stage");

	const [ctx, index, syncedAt] = await Promise.all([
		getSeasonContext(),
		getFixtureIndex(),
		getLastSuccessfulSync(),
	]);

	if (!ctx || index.length === 0) {
		return (
			<>
				<PageHeader title={t("title")} syncedAt={syncedAt} />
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

	const groups = new Map<string, typeof matches>();
	for (const m of matches) {
		const k = dayKey(m.date);
		groups.set(k, [...(groups.get(k) ?? []), m]);
	}

	return (
		<>
			<PageHeader title={t("title")} lead={t("lead")} syncedAt={syncedAt} />
			<div className="space-y-5">
				<PillNav label={t("phasesLabel")} items={phaseItems} />
				<PillNav
					label={isPlayoff ? t("stagesLabel") : t("roundsLabel")}
					items={roundItems}
				/>
				<h2 className="display text-4xl">
					{phaseLabel(tPhase, phaseSlug, phase?.name ?? phaseSlug)}
					<span className="ml-3 text-2xl text-muted">{stageName(round)}</span>
				</h2>
				{matches.length === 0 ? (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				) : (
					[...groups].map(([k, list]) => (
						<section key={k} aria-label={formatLongDay(list[0].date, locale)}>
							<h3 className="mt-6 text-sm block font-bold text-muted first-letter:uppercase">
								{formatLongDay(list[0].date, locale)}
							</h3>
							<ul>
								{list.map((m) => (
									<MatchRow key={m.id} match={m} />
								))}
							</ul>
						</section>
					))
				)}
			</div>
		</>
	);
}
