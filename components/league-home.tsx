import { getLocale, getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { buildBracket } from "@/lib/analytics/bracket";
import { playoffProgress } from "@/lib/analytics/playoff-progress";
import { type Competition, competitionKey, compHref } from "@/lib/competitions";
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
import { homeProfileOf, homeSectionsToShow } from "@/lib/ui/home-format";
import { ChampionBanner } from "./champion-banner";
import { ChampionCard } from "./champion-card";
import { CompetitionHeading } from "./competition-heading";
import { EmptyState } from "./empty-state";
import { FavoriteBanner } from "./favorite-banner";
import { FavoriteGate } from "./favorite-gate";
import { HomeBracket } from "./home-bracket";
import { HomeRecent, HomeUpcoming } from "./home-matches";
import { LeaderCard } from "./leader-card";
import { StandingsTable } from "./standings-table";

/**
 * Inicio de una competencia de formato `league-with-playoffs` (la Liga
 * Profesional): campeones de torneo y de Liga o lider anual y lideres de zona,
 * llaves en curso, zonas, proximos partidos y ultimos resultados. Todas las
 * lecturas reciben la clave de la competencia.
 */
export async function LeagueHome({
	competition,
}: {
	competition: Competition;
}) {
	const compKey = competitionKey(competition);
	const profile = homeProfileOf(competition);
	const locale = (await getLocale()) === "en" ? "en" : "es";
	const t = await getTranslations("Home");
	const tPhase = await getTranslations("Phase");
	const competitionName = competition.name[locale];

	const [ctx, zones, annual, recent, upcoming, zoneProgress] =
		await Promise.all([
			getSeasonContext(compKey),
			getZoneStandings(undefined, compKey),
			getAnnualStandings(compKey),
			// Ultimos resultados y sus goles/tarjetas: un solo query agrupado (sin N+1).
			getRecentResults(6, compKey).then(async (matches) => ({
				matches,
				events: await getMatchEvents(
					matches.map((m) => m.id),
					compKey,
				),
			})),
			getUpcomingMatches(6, compKey),
			getZonePhaseProgress(compKey),
		]);
	const currentTournament = await getCurrentTournament(compKey);
	// Cuadro de cada torneo: salen de los mismos partidos de la temporada (una lectura cacheada).
	const brackets = await Promise.all(
		TOURNAMENTS.map(async (tournament) => ({
			tournament,
			bracket: buildBracket(await getPlayoffMatches(tournament, compKey)),
		})),
	);
	// Llaves: solo mientras haya playoffs en curso (funcion pura sobre el cuadro).
	const progress = playoffProgress(
		brackets.find((b) => b.tournament === currentTournament)?.bracket ?? {
			rounds: [],
		},
	);
	// Campeones de torneo (final de playoffs decidida): van primero, antes del campeon de liga.
	const champions = profile.banners.tournamentChampions
		? tournamentBanners(brackets)
		: [];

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
	const hero = profile.banners.leagueHero
		? heroBanner(zoneProgress, annual)
		: null;
	const phaseName = phaseLabel(
		tPhase,
		ctx.currentPhase.slug,
		ctx.currentPhase.name,
	);
	// "Clausura · playoffs · 2026": torneo en curso y temporada, de los datos.
	const tournament = [...phaseName.split(/,\s*/), ctx.season.name].join(" · ");
	const zoneList = zoneNames(zones);
	// Con campeon de liga el inicio muestra solo al campeon (sin lideres de zona).
	const leaders = profile.banners.zoneLeaders
		? visibleLeaders(hero, zoneLeaders(zones, zoneList))
		: [];
	// Carta del favorito: vive en el navegador, asi que van los datos de todos los equipos.
	const favorites = favoriteStats(zones, annual);
	// Banners de otros equipos: el que ya es el favorito no se repite (regla CSS por equipo, ver favoriteBannerCss).
	const bannerCss = favoriteBannerCss(bannerRefs(hero, leaders, champions));

	const blocks: Record<string, ReactNode> = {
		banners: (
			<section aria-labelledby="kpis" className="space-y-4">
				<h2 id="kpis" className="sr-only">
					{t("kpiHeading")}
				</h2>
				<FavoriteGate slugs={Object.keys(favorites)} />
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
		),
		bracket: progress ? (
			<HomeBracket
				progress={progress}
				tournament={currentTournament}
				compKey={compKey}
			/>
		) : null,
		standings: (
			<section aria-labelledby="zonas" className="space-y-4">
				<div className="flex items-end justify-between gap-4">
					<h2 id="zonas" className="display t-h2">
						{t("zonesHeading")}
					</h2>
					<Link
						href={compHref(compKey, "tablas")}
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
		),
		upcoming: <HomeUpcoming matches={upcoming} compKey={compKey} />,
		recent: <HomeRecent matches={recent.matches} events={recent.events} />,
	};
	const shown = homeSectionsToShow(profile, {
		bracket: progress !== null,
		standings: zoneList.length > 0,
	});

	return (
		<div className="stagger-host space-y-10 sm:space-y-12">
			<header>
				<h1 className="sr-only">{competitionName}</h1>
				<p className="text-base font-semibold text-muted sm:text-lg">
					{tournament}
				</p>
			</header>
			{shown.map((id) => (
				<Fragment key={id}>{blocks[id]}</Fragment>
			))}
		</div>
	);
}
