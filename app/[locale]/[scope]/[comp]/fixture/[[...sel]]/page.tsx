import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FixtureList } from "@/components/fixture-list";
import { MatchCardGrid } from "@/components/match-card";
import { PillNav } from "@/components/pill-nav";
import { matchStage } from "@/lib/analytics/matches";
import {
	competitionKey,
	compHref,
	routeCompetition,
	usesCupLayout,
} from "@/lib/competitions";
import {
	getFixtureIndex,
	getMatchEvents,
	getRoundMatches,
	getSeasonContext,
} from "@/lib/data";
import { fixtureViewItems } from "@/lib/fixture/views";
import { dayKey, formatLongDay } from "@/lib/format";
import { phaseLabel } from "@/lib/labels";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = {
	params: Promise<{
		locale: string;
		scope: string;
		comp: string;
		sel?: string[];
	}>;
};

export async function generateStaticParams({
	params,
}: {
	params: { scope: string; comp: string };
}) {
	const index = await getFixtureIndex(`${params.scope}/${params.comp}`);
	const sels = [
		[],
		...index.flatMap((p) => p.rounds.map((r) => [p.slug, String(r)])),
	];
	return sels.map((sel) => ({ sel }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp, sel } = await params;
	const found = routeCompetition(scope, comp, "fixture");
	if (!found) return {};
	const t = await getTranslations({ locale, namespace: "Meta" });
	const cup = usesCupLayout(found);
	const values = { competition: found.name[locale === "en" ? "en" : "es"] };
	return {
		title: cup ? t("cupFixtureTitle", values) : t("fixtureTitle"),
		description: cup
			? t("cupFixtureDescription", values)
			: t("fixtureDescription"),
		alternates: seoAlternates(
			locale,
			compHref(competitionKey(found), "fixture", ...(sel ?? [])),
		),
	};
}

export default async function FixturePage({ params }: Props) {
	const { locale, scope, comp, sel } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp, "fixture");
	if (!found) notFound();
	const compKey = competitionKey(found);
	const t = await getTranslations("Fixture");
	const tPhase = await getTranslations("Phase");
	const tStage = await getTranslations("Stage");

	const [ctx, index] = await Promise.all([
		getSeasonContext(compKey),
		getFixtureIndex(compKey),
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
	const matches = await getRoundMatches(phaseSlug, round, compKey);
	const events = await getMatchEvents(
		matches.filter((m) => m.status === "finished").map((m) => m.id),
		compKey,
	);

	const stageName = (r: number) => {
		const stage = isPlayoff
			? matchStage(phaseSlug, "playoff", r, found.stageOffsets)
			: null;
		return stage
			? tStage(stage.key, "n" in stage ? { n: stage.n } : undefined)
			: t("round", { n: r });
	};

	const phaseItems = ctx.phases.map((p) => ({
		href: compHref(compKey, "fixture", p.slug),
		label: phaseLabel(tPhase, p.slug, p.name),
		current: p.slug === phaseSlug,
	}));
	const roundItems = phaseIdx.rounds.map((r) => ({
		href: compHref(compKey, "fixture", phaseSlug, r),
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
					items={fixtureViewItems(
						compKey,
						"round",
						t("viewRound"),
						t("viewDay"),
					)}
				/>
				<PillNav label={t("phasesLabel")} items={phaseItems} />
				<PillNav
					label={isPlayoff ? t("stagesLabel") : t("roundsLabel")}
					items={roundItems}
				/>
				<h2 className="display t-h2">
					{phaseLabel(tPhase, phaseSlug, phase?.name ?? phaseSlug)}
					<span className="h2-sub">{stageName(round)}</span>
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
