import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { PillNav } from "@/components/pill-nav";
import { StatsTable } from "@/components/stats-table";
import { isPlayed } from "@/lib/analytics/matches";
import { computeTeamStats } from "@/lib/analytics/team-stats";
import { getCurrentTournament, getTeams, getZoneMatches } from "@/lib/data";
import { routing } from "@/lib/i18n";
import { joinPath, seoAlternates } from "@/lib/seo";
import { parseTournament, TOURNAMENTS } from "@/lib/tournaments";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; torneo?: string[] }> };

const VIEWS = [...TOURNAMENTS, "anual"] as const;

/** `/estadisticas` (torneo en curso), `/estadisticas/apertura|clausura|anual`. */
function parseParam(torneo: string[] | undefined) {
	if (!torneo || torneo.length === 0) return { ok: true as const, id: null };
	if (torneo.length === 1) {
		if (torneo[0] === "anual")
			return { ok: true as const, id: "anual" as const };
		const id = parseTournament(torneo[0]);
		if (id) return { ok: true as const, id };
	}
	return { ok: false as const, id: null };
}

export function generateStaticParams() {
	const views: string[][] = [[], ...VIEWS.map((v) => [v])];
	return routing.locales.flatMap((locale) =>
		views.map((torneo) => ({ locale, torneo })),
	);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, torneo } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("statsTitle"),
		description: t("statsDescription"),
		alternates: seoAlternates(locale, `/estadisticas${joinPath(torneo)}`),
	};
}

export default async function StatsPage({ params }: Props) {
	const { locale, torneo } = await params;
	setRequestLocale(locale);
	const parsed = parseParam(torneo);
	if (!parsed.ok) notFound();

	const t = await getTranslations("Stats");
	const tInfo = await getTranslations("Info");
	const current = await getCurrentTournament();
	const id = parsed.id ?? current;
	const scope = id === "anual" ? null : id;

	const [teams, matches] = await Promise.all([
		getTeams(),
		getZoneMatches(scope),
	]);

	const items = VIEWS.map((v) => ({
		href: `/estadisticas/${v}`,
		label: t(v === "anual" ? "annual" : v),
		current: v === id,
	}));

	const stats = computeTeamStats(
		matches,
		teams.map((x) => x.id),
	);
	const byId = new Map(teams.map((x) => [x.id, x]));
	const rows = stats.map((s) => ({
		team: byId.get(s.teamId) as (typeof teams)[number],
		stats: s,
	}));
	const hasData = matches.some(isPlayed);
	const scopeLabel =
		id === "anual"
			? t("scopeAnnual")
			: t(id === "apertura" ? "scopeApertura" : "scopeClausura");

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-4">
				<PillNav label={t("tournamentLabel")} items={items} />
				{hasData ? (
					<>
						<StatsTable
							caption={t("caption", { scope: scopeLabel })}
							rows={rows}
							footer={
								<InfoDialog
									title={tInfo("tableLabel")}
									label={tInfo("tableLabel")}
									closeLabel={tInfo("close")}
									summary={tInfo("statsSummary")}
								>
									<dl className="tbl-legend">
										<div>
											<dt>{t("legendTopTerm")}</dt>
											<dd>{t("legendTop")}</dd>
										</div>
										<div>
											<dt>{t("legendSortTerm")}</dt>
											<dd>{t("legendSort")}</dd>
										</div>
										<div className="sm:col-span-2">
											<dt>{t("legendBasisTerm")}</dt>
											<dd>
												{t("legendBasis")} {t("legendWinless")}
											</dd>
										</div>
									</dl>
								</InfoDialog>
							}
						/>
					</>
				) : (
					<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
				)}
			</div>
		</>
	);
}
