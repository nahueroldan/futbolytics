import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { PageHeader } from "@/components/page-header";
import { PromediosTable } from "@/components/promedios-table";
import { competitionKey, compHref, routeCompetition } from "@/lib/competitions";
import { getPromedios } from "@/lib/data";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = {
	params: Promise<{ locale: string; scope: string; comp: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp } = await params;
	const found = routeCompetition(scope, comp, "promedios");
	if (!found) return {};
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("promediosTitle"),
		description: t("promediosDescription"),
		alternates: seoAlternates(
			locale,
			compHref(competitionKey(found), "promedios"),
		),
	};
}

export default async function Page({ params }: Props) {
	const { locale, scope, comp } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp, "promedios");
	if (!found) notFound();
	const t = await getTranslations("Averages");
	const tInfo = await getTranslations("Info");
	const data = await getPromedios(competitionKey(found));

	if (data.status === "empty") {
		return (
			<>
				<PageHeader title={t("title")} />
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const from = data.years[0];
	const to = data.years[data.years.length - 1];
	const lead = t("lead", { n: data.years.length, from, to });

	if (data.status === "incomplete") {
		return (
			<>
				<PageHeader title={t("title")} lead={lead} />
				<EmptyState
					title={t("incompleteTitle")}
					body={
						data.missingYears.length > 0
							? t("incompleteBody", { years: data.missingYears.join(", ") })
							: t("incompleteBodyData")
					}
				/>
			</>
		);
	}

	const { rules, rows } = data;
	const zoneSize = rows.filter((r) => r.inRelegationZone).length;
	// Descenso decidido: temporada cerrada y alguien marcado por promedio.
	const decided =
		data.closed && rows.some((r) => r.closedRelegation === "promedio");
	const hasAnnual = rows.some((r) => r.closedRelegation === "annual");
	const verified = rules?.verifiedAt != null;
	const separator = locale === "es" ? "," : ".";

	const legendList = (
		<dl className="tbl-legend">
			<div className="sm:col-span-2">
				<dt>{t("legendAvgTerm")}</dt>
				<dd>{t("legendAvg", { n: data.years.length })}</dd>
			</div>
			{zoneSize > 0 ? (
				<div>
					<dt>
						<span
							aria-hidden="true"
							className="pos-chip legend-chip legend-chip-relegation"
						>
							{rows.length}
						</span>
						{decided
							? t("legendRelegatedAverageTerm")
							: t("legendRelegationTerm")}
					</dt>
					<dd>
						{decided
							? t("legendRelegatedAverage", { n: zoneSize })
							: t("legendRelegation", { n: zoneSize })}
					</dd>
				</div>
			) : null}
			{hasAnnual ? (
				<div>
					<dt>
						<span
							aria-hidden="true"
							className="pos-chip legend-chip legend-chip-relegation"
						>
							{rows.length}
						</span>
						{t("legendRelegatedAnnualTerm")}
					</dt>
					<dd>{t("legendRelegatedAnnual")}</dd>
				</div>
			) : null}
			<div>
				<dt>=</dt>
				<dd>{t("legendTie")}</dd>
			</div>
			{rows.some((r) => r.ascendido) ? (
				<div>
					<dt>{t("legendPromotedTerm")}</dt>
					<dd>{t("legendPromoted")}</dd>
				</div>
			) : null}
		</dl>
	);
	const legend = (
		<InfoDialog
			title={tInfo("averagesLabel")}
			label={tInfo("averagesLabel")}
			closeLabel={tInfo("close")}
			summary={tInfo(decided ? "averagesSummaryClosed" : "averagesSummary")}
		>
			{legendList}
		</InfoDialog>
	);

	return (
		<>
			<PageHeader title={t("title")} lead={lead} />
			<div className="space-y-4">
				{rules ? (
					<div className="avg-note" role="note">
						{verified ? null : (
							<ShieldAlert
								aria-hidden="true"
								className="mt-0.5 size-5 shrink-0"
							/>
						)}
						<div className="space-y-1">
							<p>
								{t("rulesLine", {
									promedio: rules.byPromedio,
									annual: rules.byAnnual,
								})}{" "}
								<a
									href={rules.sourceUrl}
									rel="noopener noreferrer"
									className="font-semibold underline underline-offset-2"
								>
									{t("rulesSource")}
								</a>
							</p>
							{verified ? (
								<p>{t("rulesVerifiedNote")}</p>
							) : (
								<p>
									<strong>{t("rulesUnverifiedTitle")}.</strong>{" "}
									{t("rulesUnverifiedBody")}
								</p>
							)}
						</div>
					</div>
				) : null}
				<PromediosTable
					caption={t("caption", { from, to })}
					rows={rows}
					years={data.years}
					separator={separator}
					undecided={data.undecided}
					closed={data.closed}
					footer={legend}
				/>
				<p className="text-sm text-muted">{t("dataNote")}</p>
			</div>
		</>
	);
}
