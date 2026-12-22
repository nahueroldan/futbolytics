import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { PillNav } from "@/components/pill-nav";
import { StandingsTable } from "@/components/standings-table";
import { qualifiersPerZone } from "@/lib/analytics/matches";
import {
	competitionKey,
	compHref,
	getCompetitionByKey,
	routeCompetition,
	usesCupLayout,
} from "@/lib/competitions";
import {
	getAnnualStandings,
	getCurrentTournament,
	getPlayoffMatches,
	getSeasonContext,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { phaseLabel } from "@/lib/labels";
import { seoAlternates } from "@/lib/seo";
import {
	parseTournament,
	TOURNAMENTS,
	type Tournament,
} from "@/lib/tournaments";
import { CupTables, cupTablesStaticParams, cupUnit } from "./cup-tables";

export const revalidate = 21600;

type Props = {
	params: Promise<{
		locale: string;
		scope: string;
		comp: string;
		view?: string[];
	}>;
};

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

export async function generateStaticParams({
	params,
}: {
	params: { scope: string; comp: string };
}) {
	const compKey = `${params.scope}/${params.comp}`;
	const catalogEntry = getCompetitionByKey(compKey);
	if (catalogEntry && usesCupLayout(catalogEntry))
		return cupTablesStaticParams(compKey, cupUnit(catalogEntry));
	const current = zoneNames(await getZoneStandings(undefined, compKey));
	const views: string[][] = [
		[],
		...current.map((z) => [zoneSlug(z)]),
		["anual"],
	];
	for (const torneo of TOURNAMENTS) {
		const zs = zoneNames(await getZoneStandings(torneo, compKey));
		views.push([torneo], ...zs.map((z) => [torneo, zoneSlug(z)]));
	}
	return views.map((view) => ({ view }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp, view } = await params;
	const found = routeCompetition(scope, comp, "tablas");
	if (!found) return {};
	const t = await getTranslations({ locale, namespace: "Meta" });
	const cup = usesCupLayout(found);
	const lang = locale === "en" ? "en" : "es";
	const values = { competition: found.name[lang] };
	return {
		title: cup ? t("cupTablesTitle", values) : t("tablesTitle"),
		description: cup
			? t("cupTablesDescription", values)
			: t("tablesDescription"),
		alternates: seoAlternates(
			locale,
			compHref(competitionKey(found), "tablas", ...(view ?? [])),
		),
	};
}

export default async function TablesPage({ params }: Props) {
	const { locale, scope, comp, view } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp, "tablas");
	if (!found) notFound();
	const compKey = competitionKey(found);
	if (usesCupLayout(found))
		return <CupTables competition={found} view={view} />;
	const parsed = parseView(view);
	if (!parsed) notFound();
	const t = await getTranslations("Tables");
	const tPhase = await getTranslations("Phase");
	const tInfo = await getTranslations("Info");

	const current = await getCurrentTournament(compKey);
	const torneo = parsed.torneo ?? current;
	const [ctx, zoneRows, annualRows, playoffs] = await Promise.all([
		getSeasonContext(compKey),
		getZoneStandings(torneo, compKey),
		getAnnualStandings(compKey),
		getPlayoffMatches(torneo, compKey),
	]);

	const zones = zoneNames(zoneRows);
	const selected = parsed.sel ?? (zones[0] ? zoneSlug(zones[0]) : "anual");
	const zone = zones.find((z) => zoneSlug(z) === selected) ?? null;
	if (selected !== "anual" && !zone && (zones.length > 0 || view)) notFound();
	if (selected === "anual" && parsed.torneo) notFound();

	if (!ctx || (zoneRows.length === 0 && annualRows.length === 0)) {
		return (
			<>
				<h1 className="sr-only">{t("title")}</h1>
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
			href: compHref(compKey, "tablas", id, zoneForLinks),
			label: t(`tournament.${id}`),
			current: !isAnnual && torneo === id,
		})),
		{
			href: compHref(compKey, "tablas", "anual"),
			label: t("annual"),
			current: isAnnual,
		},
	];
	const zoneItems = zones.map((z) => ({
		href: compHref(compKey, "tablas", torneo, zoneSlug(z)),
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

	const legendList = (
		<dl className="tbl-legend">
			{qualifiers !== null ? (
				<div>
					<dt>
						<span aria-hidden="true" className="pos-chip legend-chip">
							1
						</span>
						{t("legendQualifiesTerm")}
					</dt>
					<dd>{t("legendQualifies", { n: qualifiers })}</dd>
				</div>
			) : null}
			<div>
				<dt>=</dt>
				<dd>{t("legendTie")}</dd>
			</div>
			<div className="sm:col-span-2">
				<dt>{t("tiebreakTerm")}</dt>
				<dd>{t("tiebreakNote")}</dd>
			</div>
			<div>
				<dt>{t("form")}</dt>
				<dd>{t("legendForm")}</dd>
			</div>
		</dl>
	);
	const legend = (
		<InfoDialog
			title={tInfo("tableLabel")}
			label={tInfo("tableLabel")}
			closeLabel={tInfo("close")}
			summary={
				qualifiers !== null
					? tInfo("tablesSummary", { n: qualifiers })
					: tInfo("tablesSummaryPlain")
			}
		>
			{legendList}
		</InfoDialog>
	);

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-4">
				<PillNav label={t("tournamentLabel")} items={tournamentItems} />
				{isAnnual ? null : (
					<PillNav label={t("zonesLabel")} items={zoneItems} />
				)}
				<h2 className="display t-h2">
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
						footer={legend}
					/>
				) : (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				)}
			</div>
		</>
	);
}
