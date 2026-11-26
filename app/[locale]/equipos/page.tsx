import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FavoriteButton } from "@/components/favorite-button";
import { PageHeader } from "@/components/page-header";
import { TeamBadge } from "@/components/team-badge";
import {
	getAnnualStandings,
	getLastSuccessfulSync,
	getTeams,
	getZoneStandings,
} from "@/lib/data";
import { Link } from "@/lib/i18n";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	return { title: t("teamsTitle"), description: t("teamsDescription") };
}

export default async function TeamsPage({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
	const t = await getTranslations("Teams");
	const [teams, zones, annual, syncedAt] = await Promise.all([
		getTeams(),
		getZoneStandings(),
		getAnnualStandings(),
		getLastSuccessfulSync(),
	]);

	return (
		<>
			<PageHeader
				title={t("title")}
				lead={t("lead", { n: teams.length })}
				syncedAt={syncedAt}
			/>
			{teams.length === 0 ? (
				<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
			) : (
				<ul className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{teams.map((team) => {
						const zone = zones.find((r) => r.team.id === team.id);
						const ann = annual.find((r) => r.team.id === team.id);
						return (
							<li key={team.id} className="card lift flex items-center pr-2">
								<Link
									href={`/equipos/${team.slug}`}
									className="flex min-h-20 min-w-0 flex-1 items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4 no-underline"
								>
									<TeamBadge
										slug={team.slug}
										name={team.name}
										shortCode={team.shortCode}
										size="md"
									/>
									<span className="min-w-0 flex-1">
										<span className="line-clamp-2 break-words font-bold leading-tight">
											{team.name}
										</span>
										<span className="block text-sm text-muted">
											{zone
												? t("zonePos", {
														zone: zone.group ?? "",
														n: zone.position,
													})
												: null}
											{zone && ann ? " / " : null}
											{ann ? t("annualPos", { n: ann.position }) : null}
										</span>
									</span>
									{ann ? (
										<span className="display num t-stat" title={t("annualPts")}>
											{ann.points}
										</span>
									) : null}
								</Link>
								<FavoriteButton slug={team.slug} name={team.name} />
							</li>
						);
					})}
				</ul>
			)}
		</>
	);
}
