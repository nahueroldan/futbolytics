import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChampionBanner } from "@/components/champion-banner";
import { CompetitionHeading } from "@/components/competition-heading";
import { EmptyState } from "@/components/empty-state";
import { HomeBracket } from "@/components/home-bracket";
import { LeaderCard } from "@/components/leader-card";
import { MatchCardGrid } from "@/components/match-card";
import { MatchRow } from "@/components/match-row";
import { MyTeamCard } from "@/components/my-team-card";
import { ResultCard } from "@/components/result-card";
import { StandingsTable } from "@/components/standings-table";
import { buildBracket } from "@/lib/analytics/bracket";
import { leagueChampion } from "@/lib/analytics/champion";
import { playoffProgress } from "@/lib/analytics/playoff-progress";
import { buildTeamSummaries } from "@/lib/analytics/summaries";
import {
	getAnnualStandings,
	getCurrentTournament,
	getMatchEvents,
	getPlayoffMatches,
	getRecentResults,
	getSeasonContext,
	getSeasonMatches,
	getTeams,
	getUpcomingMatches,
	getZonePhaseProgress,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { Link } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";
import { marginOverSecond } from "@/lib/ui/champion-banner";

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

	const [
		ctx,
		zones,
		annual,
		recent,
		upcoming,
		teams,
		seasonMatches,
		zoneProgress,
	] = await Promise.all([
		getSeasonContext(),
		getZoneStandings(),
		getAnnualStandings(),
		// Ultimos resultados y sus goles/tarjetas: un solo query agrupado (sin N+1).
		getRecentResults(6).then(async (matches) => ({
			matches,
			events: await getMatchEvents(matches.map((m) => m.id)),
		})),
		getUpcomingMatches(6),
		getTeams(),
		getSeasonMatches(),
		getZonePhaseProgress(),
	]);
	const currentTournament = await getCurrentTournament();
	// Llaves: solo mientras haya playoffs en curso (funcion pura sobre el cuadro).
	const progress = playoffProgress(
		buildBracket(await getPlayoffMatches(currentTournament)),
	);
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
	// Campeon de Liga (art. 24.2): solo con ambas fases de zonas completas y un unico primero.
	const champion = leagueChampion(zoneProgress, annual);
	const championRow = champion
		? annual.find((r) => r.team.slug === champion.slug)
		: undefined;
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
				{champion && championRow ? (
					<ChampionBanner
						season={ctx.season.name}
						team={champion}
						points={championRow.points}
						played={championRow.played}
						margin={marginOverSecond(annual, champion.slug)}
					/>
				) : null}
				<div
					className={
						champion && championRow
							? "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6"
							: "grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3"
					}
				>
					{annualLeader && !(champion && championRow) ? (
						<LeaderCard
							label={t("annualLeader")}
							team={annualLeader.team}
							points={annualLeader.points}
							played={annualLeader.played}
							className="sm:col-span-2 lg:col-span-1"
						/>
					) : null}
					{zoneList.map((z) => {
						const lead = zones.find((r) => r.group === z && r.position === 1);
						if (!lead) return null;
						return (
							<LeaderCard
								key={z}
								label={t("zoneLeader", { zone: z })}
								team={lead.team}
								points={lead.points}
								played={lead.played}
							/>
						);
					})}
				</div>
			</section>

			{progress ? (
				<HomeBracket progress={progress} tournament={currentTournament} />
			) : null}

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
				{recent.matches.length ? (
					<ul className="match-list">
						{recent.matches.map((m) => (
							<ResultCard key={m.id} match={m} events={recent.events[m.id]} />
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
