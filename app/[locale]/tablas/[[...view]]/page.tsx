import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PillNav } from "@/components/pill-nav";
import { StandingsTable } from "@/components/standings-table";
import {
	getAnnualStandings,
	getLastSuccessfulSync,
	getSeasonContext,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { routing } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; view?: string[] }> };

const zoneSlug = (z: string) => `zona-${z.toLowerCase()}`;

export async function generateStaticParams() {
	const zones = zoneNames(await getZoneStandings());
	const views = [[], ...zones.map((z) => [zoneSlug(z)]), ["anual"]];
	return routing.locales.flatMap((locale) =>
		views.map((view) => ({ locale, view })),
	);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return { title: t("tablesTitle"), description: t("tablesDescription") };
}

export default async function TablesPage({ params }: Props) {
	const { locale, view } = await params;
	setRequestLocale(locale);
	if (view && view.length > 1) notFound();
	const t = await getTranslations("Tables");
	const tPhase = await getTranslations("Phase");

	const [ctx, zoneRows, annualRows, syncedAt] = await Promise.all([
		getSeasonContext(),
		getZoneStandings(),
		getAnnualStandings(),
		getLastSuccessfulSync(),
	]);

	const zones = zoneNames(zoneRows);
	const selected = view?.[0] ?? (zones[0] ? zoneSlug(zones[0]) : "anual");
	const zone = zones.find((z) => zoneSlug(z) === selected) ?? null;
	if (selected !== "anual" && !zone && (zones.length > 0 || view)) notFound();

	if (!ctx || (zoneRows.length === 0 && annualRows.length === 0)) {
		return (
			<>
				<PageHeader title={t("title")} syncedAt={syncedAt} />
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const phase = ctx.standingsPhase
		? phaseLabel(tPhase, ctx.standingsPhase.slug, ctx.standingsPhase.name)
		: "";

	const items = [
		...zones.map((z) => ({
			href: `/tablas/${zoneSlug(z)}`,
			label: t("zone", { zone: z }),
			current: selected === zoneSlug(z),
		})),
		{
			href: "/tablas/anual",
			label: t("annual"),
			current: selected === "anual",
		},
	];

	const isAnnual = selected === "anual";
	const rows = isAnnual ? annualRows : zoneRows.filter((r) => r.group === zone);
	const qualifiers = isAnnual ? null : ctx.qualifiersPerZone;

	return (
		<>
			<PageHeader
				title={t("title")}
				lead={
					isAnnual
						? t("leadAnnual", { season: ctx.season.name })
						: t("leadZone", { phase })
				}
				syncedAt={syncedAt}
			/>
			<div className="space-y-4">
				<PillNav label={t("viewsLabel")} items={items} />
				<h2 className="display text-4xl">
					{isAnnual ? t("annual") : t("zone", { zone: zone as string })}
				</h2>
				{rows.length ? (
					<StandingsTable
						caption={
							isAnnual
								? t("captionAnnual", { season: ctx.season.name })
								: t("captionZone", { zone: zone as string, phase })
						}
						rows={rows}
						qualifiers={qualifiers}
					/>
				) : (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				)}
				<dl className="grid gap-x-8 gap-y-1 text-sm text-muted sm:grid-cols-2">
					{qualifiers !== null ? (
						<div className="flex gap-2">
							<dt className="font-semibold text-zone-playoff">
								{t("legendQualifiesTerm")}
							</dt>
							<dd>{t("legendQualifies", { n: qualifiers })}</dd>
						</div>
					) : null}
					<div className="flex gap-2">
						<dt className="font-semibold text-ink">=</dt>
						<dd>{t("legendTie")}</dd>
					</div>
					<div className="flex gap-2">
						<dt className="font-semibold text-ink">{t("form")}</dt>
						<dd>{t("legendForm")}</dd>
					</div>
				</dl>
			</div>
		</>
	);
}
