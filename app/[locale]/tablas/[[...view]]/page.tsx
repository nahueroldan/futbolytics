import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PillNav } from "@/components/pill-nav";
import { StandingsTable } from "@/components/standings-table";
import { qualifiersPerZone } from "@/lib/analytics/matches";
import {
	getAnnualStandings,
	getCurrentTournament,
	getLastSuccessfulSync,
	getPlayoffMatches,
	getSeasonContext,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { routing } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";
import {
	parseTournament,
	TOURNAMENTS,
	type Tournament,
} from "@/lib/tournaments";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; view?: string[] }> };

const zoneSlug = (z: string) => `zona-${z.toLowerCase()}`;

/**
 * Vistas: `/tablas` (torneo en curso), `/tablas/zona-a`, `/tablas/anual`,
 * `/tablas/apertura`, `/tablas/clausura/zona-b`. Devuelve null si no existe.
 */
function parseView(view: string[] | undefined): {
	torneo: Tournament | null;
	sel: string | null;
} | null {
	if (!view || view.length === 0) return { torneo: null, sel: null };
	const first = parseTournament(view[0]);
	if (first) {
		if (view.length === 1) return { torneo: first, sel: null };
		if (view.length === 2 && /^zona-[a-z0-9]+$/.test(view[1]))
			return { torneo: first, sel: view[1] };
		return null;
	}
	if (view.length === 1) return { torneo: null, sel: view[0] };
	return null;
}

export async function generateStaticParams() {
	const current = zoneNames(await getZoneStandings());
	const views: string[][] = [
		[],
		...current.map((z) => [zoneSlug(z)]),
		["anual"],
	];
	for (const torneo of TOURNAMENTS) {
		const zs = zoneNames(await getZoneStandings(torneo));
		views.push([torneo], ...zs.map((z) => [torneo, zoneSlug(z)]));
	}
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
	const parsed = parseView(view);
	if (!parsed) notFound();
	const t = await getTranslations("Tables");
	const tPhase = await getTranslations("Phase");

	const current = await getCurrentTournament();
	const torneo = parsed.torneo ?? current;
	const [ctx, zoneRows, annualRows, playoffs, syncedAt] = await Promise.all([
		getSeasonContext(),
		getZoneStandings(torneo),
		getAnnualStandings(),
		getPlayoffMatches(torneo),
		getLastSuccessfulSync(),
	]);

	const zones = zoneNames(zoneRows);
	const selected = parsed.sel ?? (zones[0] ? zoneSlug(zones[0]) : "anual");
	const zone = zones.find((z) => zoneSlug(z) === selected) ?? null;
	if (selected !== "anual" && !zone && (zones.length > 0 || view)) notFound();
	if (selected === "anual" && parsed.torneo) notFound();

	if (!ctx || (zoneRows.length === 0 && annualRows.length === 0)) {
		return (
			<>
				<PageHeader title={t("title")} syncedAt={syncedAt} />
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const phaseSlug = ctx.phases.find(
		(p) => p.kind === "regular" && p.slug === torneo,
	)?.slug;
	const phase = phaseSlug ? phaseLabel(tPhase, phaseSlug, torneo) : "";
	const isAnnual = selected === "anual";

	const zoneForLinks = isAnnual
		? zones[0]
			? zoneSlug(zones[0])
			: null
		: selected;
	const tournamentItems = [
		...TOURNAMENTS.map((id) => ({
			href: zoneForLinks ? `/tablas/${id}/${zoneForLinks}` : `/tablas/${id}`,
			label: t(`tournament.${id}`),
			current: !isAnnual && torneo === id,
		})),
		{
			href: "/tablas/anual",
			label: t("annual"),
			current: isAnnual,
		},
	];
	const zoneItems = zones.map((z) => ({
		href: `/tablas/${torneo}/${zoneSlug(z)}`,
		label: t("zone", { zone: z }),
		current: selected === zoneSlug(z),
	}));

	const rows = isAnnual ? annualRows : zoneRows.filter((r) => r.group === zone);
	const firstRound = new Set(
		playoffs.filter((m) => m.round === 1).flatMap((m) => [m.homeId, m.awayId]),
	);
	const qualifiers = isAnnual
		? null
		: (qualifiersPerZone(firstRound.size) ?? ctx.qualifiersPerZone);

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
				<PillNav label={t("tournamentLabel")} items={tournamentItems} />
				{isAnnual ? null : (
					<PillNav label={t("zonesLabel")} items={zoneItems} />
				)}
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
					<div className="flex gap-2 sm:col-span-2">
						<dt className="font-semibold text-ink">{t("tiebreakTerm")}</dt>
						<dd>{t("tiebreakNote")}</dd>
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
