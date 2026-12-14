import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { PillNav } from "@/components/pill-nav";
import { StandingsTable } from "@/components/standings-table";
import { type Competition, competitionKey, compHref } from "@/lib/competitions";
import { getSeasonContext, getZoneStandings, zoneNames } from "@/lib/data";

/** `grupo-a`: segmento de URL del grupo. */
export const groupSlug = (z: string) => `grupo-${z.toLowerCase()}`;

/**
 * Vistas de las tablas de una copa: `/tablas` (primer grupo) y `/tablas/grupo-b`.
 * Devuelve null si la URL no existe.
 */
export function parseCupView(
	view: string[] | undefined,
): { sel: string | null } | null {
	if (!view || view.length === 0) return { sel: null };
	if (view.length === 1 && /^grupo-[a-z0-9]+$/.test(view[0]))
		return { sel: view[0] };
	return null;
}

/** Paginas de tablas a generar de una copa: la raiz y un grupo por pagina. */
export async function cupTablesStaticParams(compKey: string) {
	const groups = zoneNames(await getZoneStandings(undefined, compKey));
	return [[], ...groups.map((g) => [groupSlug(g)])].map((view) => ({ view }));
}

/**
 * Tablas de una copa: fase de grupos, un grupo por vista (sin Apertura/Clausura
 * ni tabla anual, que son de la liga). Los primeros `groupQualifiers` de cada grupo
 * pasan a octavos.
 */
export async function CupTables({
	competition,
	view,
}: {
	competition: Competition;
	view: string[] | undefined;
}) {
	const compKey = competitionKey(competition);
	const parsed = parseCupView(view);
	if (!parsed) notFound();
	const t = await getTranslations("Tables");
	const tInfo = await getTranslations("Info");

	const [ctx, rows] = await Promise.all([
		getSeasonContext(compKey),
		getZoneStandings(undefined, compKey),
	]);
	const groups = zoneNames(rows);
	const selected = parsed.sel ?? (groups[0] ? groupSlug(groups[0]) : null);
	const group = groups.find((g) => groupSlug(g) === selected) ?? null;
	if (parsed.sel && !group) notFound();

	if (!ctx || rows.length === 0 || !group) {
		return (
			<>
				<h1 className="sr-only">{t("title")}</h1>
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const qualifiers = competition.groupQualifiers ?? null;
	const groupItems = groups.map((g) => ({
		href: compHref(compKey, "tablas", groupSlug(g)),
		label: t("group", { zone: g }),
		current: selected === groupSlug(g),
	}));

	const legend = (
		<InfoDialog
			title={tInfo("tableLabel")}
			label={tInfo("tableLabel")}
			closeLabel={tInfo("close")}
			summary={
				qualifiers !== null
					? tInfo("tablesSummaryCup", { n: qualifiers })
					: tInfo("tablesSummaryPlain")
			}
		>
			<dl className="tbl-legend">
				{qualifiers !== null ? (
					<div>
						<dt>
							<span aria-hidden="true" className="pos-chip legend-chip">
								1
							</span>
							{t("legendQualifiesTerm")}
						</dt>
						<dd>{t("legendQualifiesCup", { n: qualifiers })}</dd>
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
		</InfoDialog>
	);

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-4">
				<PillNav label={t("groupsLabel")} items={groupItems} />
				<h2 className="display t-h2">{t("group", { zone: group })}</h2>
				<StandingsTable
					caption={t("captionGroup", { zone: group })}
					rows={rows.filter((r) => r.group === group)}
					qualifiers={qualifiers}
					qualifiesTo="octavos"
					footer={legend}
				/>
			</div>
		</>
	);
}
