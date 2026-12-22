import { getLocale, getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { buildBracket, trimEmptyLeadingRounds } from "@/lib/analytics/bracket";
import { tournamentChampion } from "@/lib/analytics/champion";
import { playoffProgress } from "@/lib/analytics/playoff-progress";
import { type Competition, competitionKey, compHref } from "@/lib/competitions";
import {
	getCupKnockoutMatches,
	getMatchEvents,
	getRecentResults,
	getSeasonContext,
	getUpcomingMatches,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { Link } from "@/lib/i18n";
import { phaseLabel } from "@/lib/labels";
import {
	cupBannerRefs,
	favoriteBannerCss,
	favoriteStats,
} from "@/lib/ui/home-banners";
import { homeProfileOf, homeSectionsToShow } from "@/lib/ui/home-format";
import { ChampionBanner } from "./champion-banner";
import { CompetitionHeading } from "./competition-heading";
import { EmptyState } from "./empty-state";
import { FavoriteBanner } from "./favorite-banner";
import { FavoriteGate } from "./favorite-gate";
import { HomeBracket } from "./home-bracket";
import { HomeRecent, HomeUpcoming } from "./home-matches";
import { StandingsTable } from "./standings-table";

/**
 * Tambien sirve al formato `zones-knockout` (divisiones con reducido): mismas
 * secciones con las posiciones por zona, sin banner de campeon ni chips de
 * clasificados (el ganador del reducido asciende).
 *
 * Inicio de una competencia de formato `cup-groups-knockout` (la Copa
 * Libertadores): temporada y fase, banner del campeon de la copa (el ganador de
 * la final, la misma logica pura que el campeon de las llaves), progreso de las
 * eliminatorias mientras haya, tablas compactas de cada grupo, proximos
 * partidos y ultimos resultados. NO lleva lideres de zona, campeon de Liga ni
 * de torneo, ni promedios (no existen en una copa).
 */
export async function CupHome({ competition }: { competition: Competition }) {
	const compKey = competitionKey(competition);
	const profile = homeProfileOf(competition);
	const locale = (await getLocale()) === "en" ? "en" : "es";
	const t = await getTranslations("Home");
	const tPhase = await getTranslations("Phase");
	const name = competition.name[locale];
	const shortName = (competition.shortName ?? competition.name)[locale];

	const [ctx, groupRows, recent, upcoming, knockout] = await Promise.all([
		getSeasonContext(compKey),
		getZoneStandings(undefined, compKey),
		getRecentResults(6, compKey).then(async (matches) => ({
			matches,
			events: await getMatchEvents(
				matches.map((m) => m.id),
				compKey,
			),
		})),
		getUpcomingMatches(6, compKey),
		getCupKnockoutMatches(compKey),
	]);

	if (!ctx || (groupRows.length === 0 && recent.matches.length === 0)) {
		return (
			<>
				<div className="mb-6">
					<CompetitionHeading />
				</div>
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			</>
		);
	}

	const bracket = trimEmptyLeadingRounds(buildBracket(knockout));
	const progress = profile.sections.includes("bracket")
		? playoffProgress(bracket)
		: null;
	const champion = profile.banners.cupChampion
		? tournamentChampion(bracket)
		: null;
	const groups = zoneNames(groupRows);
	// Carta del favorito: solo si el equipo juega esta competencia (tiene fila en los grupos).
	const favorites = favoriteStats(groupRows, []);
	const refs = cupBannerRefs(champion);
	// Un solo banner (el campeon): una columna del ancho de un banner, no tres.
	const bannerCss = favoriteBannerCss(refs, { cols: "minmax(0, 24rem)" });
	const phaseName = phaseLabel(
		tPhase,
		ctx.currentPhase.slug,
		ctx.currentPhase.name,
	);
	const heading = [...phaseName.split(/,\s*/), ctx.season.name].join(" · ");
	const byZone = profile.standings === "zones";
	const qualifiers = byZone ? null : (competition.groupQualifiers ?? null);

	const blocks: Record<string, ReactNode> = {
		banners: (
			// Sin campeon ni favorito el bloque no ocupa lugar (`data-empty`, ver `.bnr-section`).
			<section
				aria-labelledby="kpis"
				className="bnr-section space-y-4"
				data-empty={refs.length === 0 ? "" : undefined}
			>
				<h2 id="kpis" className="sr-only">
					{t(byZone ? "zonesKpiHeading" : "cupKpiHeading")}
				</h2>
				<FavoriteGate slugs={Object.keys(favorites)} />
				{/* Contenido fijo del servidor (slugs y claves validados), no del usuario. */}
				<style
					// biome-ignore lint/security/noDangerouslySetInnerHtml: CSS generado por favoriteBannerCss con slugs y claves validados
					dangerouslySetInnerHTML={{ __html: bannerCss }}
				/>
				<ul className="bnr">
					<li className="bnr-fav">
						<FavoriteBanner
							stats={favorites}
							placeKind={byZone ? "zone" : "group"}
						/>
					</li>
					{champion ? (
						<li data-banner="copa" data-team={champion.team.slug}>
							<ChampionBanner
								label={t("cupChampion", {
									competition: shortName,
									season: ctx.season.name,
								})}
								short={t("cupChampionShort", { competition: shortName })}
								titleId="copa-title"
								team={champion.team}
							/>
						</li>
					) : null}
				</ul>
			</section>
		),
		bracket: progress ? (
			<HomeBracket progress={progress} label={name} compKey={compKey} />
		) : null,
		standings: (
			<section aria-labelledby="grupos" className="space-y-4">
				<div className="flex items-end justify-between gap-4">
					<h2 id="grupos" className="display t-h2">
						{t(byZone ? "zonesHeading" : "groupsHeading")}
					</h2>
					<Link
						href={compHref(compKey, "tablas")}
						className="inline-flex min-h-11 items-center text-sm font-semibold underline"
					>
						{t("fullTables")}
					</Link>
				</div>
				<div
					className={`grid grid-cols-1 gap-6 ${groups.length > 1 ? "lg:grid-cols-2" : ""}`}
				>
					{groups.map((g) => (
						<div key={g} className="min-w-0">
							{byZone && groups.length === 1 ? null : (
								<h3 className="mb-2 text-lg font-bold">
									{t(byZone ? "zoneTitle" : "groupTitle", { zone: g })}
								</h3>
							)}
							<StandingsTable
								variant="compact"
								caption={
									byZone
										? t("zoneTitle", { zone: g })
										: t("groupCaption", { zone: g, n: qualifiers ?? 0 })
								}
								rows={groupRows.filter((r) => r.group === g)}
								qualifiers={qualifiers}
								qualifiesTo="octavos"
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
		standings: groups.length > 0,
	});

	return (
		<div className="stagger-host space-y-10 sm:space-y-12">
			<header>
				<h1 className="sr-only">{name}</h1>
				<p className="text-base font-semibold text-muted sm:text-lg">
					{heading}
				</p>
			</header>
			{shown.map((id) => (
				<Fragment key={id}>{blocks[id]}</Fragment>
			))}
		</div>
	);
}
