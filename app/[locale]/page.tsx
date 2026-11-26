import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CompetitionHeading } from "@/components/competition-heading";
import { EmptyState } from "@/components/empty-state";
import { FreshnessBadge } from "@/components/freshness-badge";
import { KpiCard } from "@/components/kpi-card";
import { MatchCardGrid } from "@/components/match-card";
import { MatchRow } from "@/components/match-row";
import { MyTeamCard } from "@/components/my-team-card";
import { StandingsTable } from "@/components/standings-table";
import { buildTeamSummaries } from "@/lib/analytics/summaries";
import {
	getAnnualStandings,
	getLastSuccessfulSync,
	getRecentResults,
	getSeasonContext,
	getSeasonMatches,
	getTeams,
	getUpcomingMatches,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { Link } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return { title: t("homeTitle"), description: t("homeDescription") };
}

export default async function HomePage({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Home");
	const tPhase = await getTranslations("Phase");

	const [ctx, zones, annual, recent, upcoming, syncedAt, teams, seasonMatches] =
		await Promise.all([
			getSeasonContext(),
			getZoneStandings(),
			getAnnualStandings(),
			getRecentResults(6),
			getUpcomingMatches(6),
			getLastSuccessfulSync(),
			getTeams(),
			getSeasonMatches(),
		]);
	const summaries = buildTeamSummaries(teams, zones, annual, seasonMatches);

	if (!ctx || (zones.length === 0 && annual.length === 0)) {
		return (
			<>
				<div className="mb-6">
					<CompetitionHeading />
				</div>
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const annualLeader = annual[0];
	const phaseName = phaseLabel(
		tPhase,
		ctx.currentPhase.slug,
		ctx.currentPhase.name,
	);
	// "Clausura · playoffs · 2026": torneo en curso y temporada, de los datos.
	const tournament = [...phaseName.split(/,\s*/), ctx.season.name].join(" · ");
	const zoneList = zoneNames(zones);
	const upcomingCards = upcoming.filter((m) => m.status === "scheduled");
	const upcomingRows = upcoming.filter((m) => m.status !== "scheduled");

	return (
		<div className="stagger-host space-y-10 sm:space-y-12">
			<section className="hero-dark px-6 py-10 sm:px-10 sm:py-14">
				<PitchLines />
				<div className="relative">
					<CompetitionHeading />
					<p className="mt-4 text-base font-semibold text-chalk/85 sm:text-lg">
						{tournament}
					</p>
				</div>
			</section>

			<MyTeamCard summaries={summaries} />

			<section aria-labelledby="kpis" className="space-y-4">
				<h2 id="kpis" className="sr-only">
					{t("kpiHeading")}
				</h2>
				<FreshnessBadge syncedAt={syncedAt} />
				<div className="grid gap-6 sm:grid-cols-3">
					{annualLeader ? (
						<KpiCard
							label={t("annualLeader")}
							value={annualLeader.points}
							hint={
								<Link
									href={`/equipos/${annualLeader.team.slug}`}
									className="font-semibold"
								>
									{annualLeader.team.name}
								</Link>
							}
						>
							<p className="mt-1 text-sm text-muted">
								{t("ptsIn", { n: annualLeader.played })}
							</p>
						</KpiCard>
					) : null}
					{zoneList.map((z) => {
						const lead = zones.find((r) => r.group === z && r.position === 1);
						if (!lead) return null;
						return (
							<KpiCard
								key={z}
								label={t("zoneLeader", { zone: z })}
								value={lead.points}
								hint={
									<Link
										href={`/equipos/${lead.team.slug}`}
										className="font-semibold"
									>
										{lead.team.name}
									</Link>
								}
							>
								<p className="mt-1 text-sm text-muted">
									{t("ptsIn", { n: lead.played })}
								</p>
							</KpiCard>
						);
					})}
				</div>
			</section>

			{zoneList.length > 0 ? (
				<section aria-labelledby="zonas" className="space-y-4">
					<div className="flex items-end justify-between gap-4">
						<h2 id="zonas" className="display t-h2">
							{t("zonesHeading")}
						</h2>
						<Link href="/tablas" className="text-sm font-semibold underline">
							{t("fullTables")}
						</Link>
					</div>
					<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
						{zoneList.map((z) => (
							<div key={z} className="min-w-0">
								<h3 className="mb-2 text-lg font-bold">
									{t("zoneTitle", { zone: z })}
								</h3>
								<StandingsTable
									variant="compact"
									caption={t("zoneCaption", { zone: z })}
									rows={zones.filter((r) => r.group === z).slice(0, 8)}
									qualifiers={ctx.qualifiersPerZone}
								/>
							</div>
						))}
					</div>
				</section>
			) : null}

			<section aria-labelledby="proximos" className="min-w-0 space-y-4">
				<div className="flex items-end justify-between gap-4">
					<h2 id="proximos" className="display t-h2">
						{t("upcoming")}
					</h2>
					<Link href="/fixture" className="text-sm font-semibold underline">
						{t("fullFixture")}
					</Link>
				</div>
				{upcomingCards.length ? (
					<MatchCardGrid matches={upcomingCards} />
				) : null}
				{upcomingRows.length ? (
					<ul className="match-list">
						{upcomingRows.map((m) => (
							<MatchRow key={m.id} match={m} stacked />
						))}
					</ul>
				) : null}
				{upcoming.length === 0 ? (
					<p className="text-muted">{t("noUpcoming")}</p>
				) : null}
			</section>

			<section aria-labelledby="ultimos" className="min-w-0 space-y-3">
				<h2 id="ultimos" className="display t-h2">
					{t("recent")}
				</h2>
				{recent.length ? (
					<ul className="match-list">
						{recent.map((m) => (
							<MatchRow key={m.id} match={m} stacked />
						))}
					</ul>
				) : (
					<p className="text-muted">{t("noRecent")}</p>
				)}
			</section>
		</div>
	);
}

/** Marcas de cancha como textura: circulo central y linea de medio. */
function PitchLines() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 400 240"
			preserveAspectRatio="xMaxYMid slice"
			className="pointer-events-none absolute inset-y-0 right-0 h-full w-full max-w-3xl opacity-25"
		>
			<g fill="none" stroke="#f4f7f1" strokeWidth="2">
				<line x1="300" y1="-10" x2="300" y2="250" />
				<circle cx="300" cy="120" r="64" />
				<circle cx="300" cy="120" r="3" fill="#f4f7f1" />
				<rect x="380" y="60" width="60" height="120" />
				<rect x="220" y="-40" width="160" height="60" />
			</g>
		</svg>
	);
}
