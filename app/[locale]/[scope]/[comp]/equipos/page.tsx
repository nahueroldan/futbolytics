import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { TeamsGrid, type TeamTile } from "@/components/teams-grid";
import {
	competitionKey,
	compHref,
	routeCompetition,
	usesCupLayout,
} from "@/lib/competitions";
import {
	getAnnualStandings,
	getCompetitionTeams,
	getSeasonContext,
	getZoneStandings,
} from "@/lib/data";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = {
	params: Promise<{ locale: string; scope: string; comp: string }>;
};

/** El layout genera (scope, comp) de cada competencia `live`; esta seccion no suma segmentos. */
export function generateStaticParams() {
	return [{}];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp } = await params;
	const found = routeCompetition(scope, comp, "equipos");
	if (!found) return {};
	const t = await getTranslations({ locale, namespace: "Meta" });
	const values = { competition: found.name[locale === "en" ? "en" : "es"] };
	return {
		title: t("compTeamsTitle", values),
		description: t("compTeamsDescription", values),
		alternates: seoAlternates(
			locale,
			compHref(competitionKey(found), "equipos"),
		),
	};
}

/**
 * Equipos de UNA competencia (`season_teams` de su temporada vigente): el mismo
 * carrusel que la lista global `/equipos`. Liga: posicion en la zona y tabla
 * anual; copa: posicion y cifras de la fase de grupos (no hay tabla anual). Las
 * fichas (`/equipos/[slug]`) y el favorito siguen siendo globales.
 */
export default async function CompetitionTeamsPage({ params }: Props) {
	const { locale, scope, comp } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp, "equipos");
	if (!found) notFound();
	const compKey = competitionKey(found);
	const cup = usesCupLayout(found);
	const t = await getTranslations("Teams");
	const [teams, zones, annual, ctx] = await Promise.all([
		getCompetitionTeams(compKey),
		getZoneStandings(undefined, compKey),
		cup ? Promise.resolve([]) : getAnnualStandings(compKey),
		getSeasonContext(compKey),
	]);

	const tiles: TeamTile[] = teams.map((team) => {
		const zone = zones.find((r) => r.team.id === team.id);
		const ann = annual.find((r) => r.team.id === team.id);
		// Copa: las cifras salen de la fila del grupo (no hay tabla anual).
		const stats = cup ? zone : ann;
		return {
			team,
			zone: zone ? { group: zone.group, position: zone.position } : null,
			annual: stats
				? {
						position: stats.position,
						points: stats.points,
						played: stats.played,
						won: stats.won,
						drawn: stats.drawn,
						lost: stats.lost,
						goalsFor: stats.goalsFor,
						goalsAgainst: stats.goalsAgainst,
					}
				: null,
		};
	});

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			{teams.length === 0 ? (
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			) : (
				<TeamsGrid
					locale={locale}
					season={ctx?.season.name ?? ""}
					tiles={tiles}
					kind={cup ? "cup" : "league"}
					unit={found.format === "division" ? "zone" : "group"}
				/>
			)}
		</>
	);
}
