import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { TeamsGrid } from "@/components/teams-grid";
import {
	getAnnualStandings,
	getSeasonContext,
	getTeams,
	getZoneStandings,
} from "@/lib/data";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return {
		title: t("teamsTitle"),
		description: t("teamsDescription"),
		alternates: seoAlternates(locale, "/equipos"),
	};
}

export default async function TeamsPage({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Teams");
	const [teams, zones, annual, ctx] = await Promise.all([
		getTeams(),
		getZoneStandings(),
		getAnnualStandings(),
		getSeasonContext(),
	]);

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			{teams.length === 0 ? (
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			) : (
				<TeamsGrid
					locale={locale}
					season={ctx?.season.name ?? ""}
					tiles={teams.map((team) => {
						const zone = zones.find((r) => r.team.id === team.id);
						const ann = annual.find((r) => r.team.id === team.id);
						return {
							team,
							zone: zone
								? { group: zone.group, position: zone.position }
								: null,
							annual: ann
								? {
										position: ann.position,
										points: ann.points,
										played: ann.played,
										won: ann.won,
										drawn: ann.drawn,
										lost: ann.lost,
										goalsFor: ann.goalsFor,
										goalsAgainst: ann.goalsAgainst,
									}
								: null,
						};
					})}
				/>
			)}
		</>
	);
}
