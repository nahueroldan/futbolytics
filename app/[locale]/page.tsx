import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChampionBanner } from "@/components/champion-banner";
import { ChampionCard } from "@/components/champion-card";
import { CompetitionHeading } from "@/components/competition-heading";
import { EmptyState } from "@/components/empty-state";
import { FavoriteBanner } from "@/components/favorite-banner";
import { HomeBracket } from "@/components/home-bracket";
import { LeaderCard } from "@/components/leader-card";
import { MatchCardGrid } from "@/components/match-card";
import { MatchRow } from "@/components/match-row";
import { ResultCard } from "@/components/result-card";
import { ResultsGrid } from "@/components/results-grid";
import { StandingsTable } from "@/components/standings-table";
import { buildBracket } from "@/lib/analytics/bracket";
import { playoffProgress } from "@/lib/analytics/playoff-progress";
import {
	compHref,
	DEFAULT_COMPETITION_KEY,
	DEFAULT_COUNTRY,
	getDefaultCompetition,
} from "@/lib/competitions";
import {
	getAnnualStandings,
	getCurrentTournament,
	getMatchEvents,
	getPlayoffMatches,
	getRecentResults,
	getSeasonContext,
	getUpcomingMatches,
	getZonePhaseProgress,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { Link } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";
import { seoAlternates } from "@/lib/seo";
import { TOURNAMENTS } from "@/lib/tournaments";
import {
	bannerRefs,
	favoriteBannerCss,
	favoriteStats,
	heroBanner,
	tournamentBanners,
	visibleLeaders,
	zoneLeaders,
} from "@/lib/ui/home-banners";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("homeTitle"),
		description: t("homeDescription"),
		alternates: seoAlternates(locale, ""),
	};
}

export default async function HomePage({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Home");
	const tPhase = await getTranslations("Phase");
	const competitionName =
		getDefaultCompetition(DEFAULT_COUNTRY)?.name[
			locale === "en" ? "en" : "es"
		] ?? "";

	const [ctx, zones, annual, recent, upcoming, zoneProgress] =
		await Promise.all([
			getSeasonContext(),
			getZoneStandings(),
			getAnnualStandings(),
			// Ultimos resultados y sus goles/tarjetas: un solo query agrupado (sin N+1).
			getRecentResults(6).then(async (matches) => ({
				matches,
				events: await getMatchEvents(matches.map((m) => m.id)),
			})),
			getUpcomingMatches(6),
			getZonePhaseProgress(),
		]);
	const currentTournament = await getCurrentTournament();
	// Cuadro de cada torneo: salen de los mismos partidos de la temporada (una lectura cacheada).
	const brackets = await Promise.all(
		TOURNAMENTS.map(async (tournament) => ({
			tournament,
			bracket: buildBracket(await getPlayoffMatches(tournament)),
		})),
	);
	// Llaves: solo mientras haya playoffs en curso (funcion pura sobre el cuadro).
	const progress = playoffProgress(
		brackets.find((b) => b.tournament === currentTournament)?.bracket ?? {
			rounds: [],
		},
	);
	// Campeones de torneo (final de playoffs decidida): van primero, antes del campeon de liga.
	const champions = tournamentBanners(brackets);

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

	// Campeon de Liga (art. 24.2) o, sin campeon, el lider anual (lib/ui/home-banners).
	const hero = heroBanner(zoneProgress, annual);
	const phaseName = phaseLabel(
		tPhase,
		ctx.currentPhase.slug,
		ctx.currentPhase.name,
	);
	// "Clausura · playoffs · 2026": torneo en curso y temporada, de los datos.
	const tournament = [...phaseName.split(/,\s*/), ctx.season.name].join(" · ");
	const zoneList = zoneNames(zones);
	// Con campeon de liga el inicio muestra solo al campeon (sin lideres de zona).
	const leaders = visibleLeaders(hero, zoneLeaders(zones, zoneList));
	// Carta del favorito: vive en el navegador, asi que van los datos de todos los equipos.
	const favorites = favoriteStats(zones, annual);
	// Banners de otros equipos: el que ya es el favorito no se repite (regla CSS por equipo, ver favoriteBannerCss).
	const bannerCss = favoriteBannerCss(bannerRefs(hero, leaders, champions));
	const upcomingCards = upcoming.filter((m) => m.status === "scheduled");
	const upcomingRows = upcoming.filter((m) => m.status !== "scheduled");

	return (
		<div className="stagger-host space-y-10 sm:space-y-12">
			<header>
				<h1 className="sr-only">{competitionName}</h1>
				<p className="text-base font-semibold text-muted sm:text-lg">
					{tournament}
				</p>
			</header>

			<section aria-labelledby="kpis" className="space-y-4">
				<h2 id="kpis" className="sr-only">
					{t("kpiHeading")}
				</h2>
				{/* Contenido fijo del servidor (slugs y claves validados), no del usuario. */}
				<style
					// biome-ignore lint/security/noDangerouslySetInnerHtml: CSS generado por favoriteBannerCss con slugs y claves validados
					dangerouslySetInnerHTML={{ __html: bannerCss }}
				/>
				<ul className="bnr">
					<li className="bnr-fav">
						<FavoriteBanner stats={favorites} />
					</li>
					{champions.map((c) => {
						const name = t(`tournaments.${c.tournament}`);
						return (
							<li
								key={c.tournament}
								data-banner={`torneo-${c.tournament}`}
								data-team={c.champion.team.slug}
							>
								<ChampionBanner
									label={t("tournamentChampion", {
										tournament: name,
										season: ctx.season.name,
									})}
									short={t("tournamentShort", { tournament: name })}
									titleId={`torneo-${c.tournament}-title`}
									team={c.champion.team}
								/>
							</li>
						);
					})}
					{hero?.kind === "champion" ? (
						<li data-banner="liga" data-team={hero.team.slug}>
							<ChampionBanner
								label={t("champion", { season: ctx.season.name })}
								short={t("championShort")}
								titleId="champion-title"
								team={hero.team}
							/>
						</li>
					) : null}
					{hero?.kind === "annual" ? (
						<li data-banner="hero" data-team={hero.team.slug}>
							<ChampionCard
								label={t("annualLeader")}
								team={hero.team}
								points={hero.points}
								played={hero.played}
								margin={hero.margin}
							/>
						</li>
					) : null}
					{leaders.map((l) => (
						<li
							key={l.zone}
							data-banner={`zone-${l.zone}`}
							data-team={l.team.slug}
						>
							<LeaderCard
								label={t("zoneLeader", { zone: l.zone })}
								zone={l.zone}
								titleId={`zone-leader-${l.zone}`}
								team={l.team}
								points={l.points}
								played={l.played}
							/>
						</li>
					))}
				</ul>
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
						<Link
							href={compHref(DEFAULT_COMPETITION_KEY, "tablas")}
							className="inline-flex min-h-11 items-center text-sm font-semibold underline"
						>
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
					<Link
						href={compHref(DEFAULT_COMPETITION_KEY, "fixture")}
						className="inline-flex min-h-11 items-center text-sm font-semibold underline"
					>
						{t("fullFixture")}
					</Link>
				</div>
				{upcomingCards.length ? (
					<MatchCardGrid matches={upcomingCards} userColumns favoriteMark />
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
					<ResultsGrid>
						{recent.matches.map((m) => (
							<ResultCard key={m.id} match={m} events={recent.events[m.id]} />
						))}
					</ResultsGrid>
				) : (
					<p className="text-muted">{t("noRecent")}</p>
				)}
			</section>
		</div>
	);
}
