import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TournamentChampion } from "@/lib/analytics/champion";
import type { Tournament } from "@/lib/tournaments";
import { BannerCard } from "./banner-card";

/**
 * Banner del campeon de un torneo (Apertura o Clausura) en el inicio: el
 * ganador de la final de playoffs. Banner vertical chico (`BannerCard`,
 * variante leader) con trofeo y halo del campeon; no lleva puntos (el torneo se
 * define por playoffs): la cifra grande es el marcador de la final y el detalle,
 * los penales si los hubo y el rival. En movil gira como los demas.
 */
export function TournamentChampionCard({
	tournament,
	season,
	champion,
}: {
	tournament: Tournament;
	season: string;
	champion: TournamentChampion;
}) {
	const t = useTranslations("Home");
	const { team, rival, goalsFor, goalsAgainst, penalties } = champion;
	const name = t(`tournaments.${tournament}`);
	return (
		<BannerCard
			variant="leader"
			title={t("tournamentChampion", { tournament: name, season })}
			titleId={`torneo-${tournament}-title`}
			icon={<Trophy />}
			team={team}
			points={`${goalsFor}-${goalsAgainst}`}
			unit={
				penalties
					? t("tournamentFinalPens", {
							f: penalties.for,
							a: penalties.against,
						})
					: t("tournamentFinal")
			}
			detail={t("tournamentVs", { rival: rival.name })}
			champion
			className="bn-tourn"
			flip={{
				short: t("tournamentShort", { tournament: name }),
				open: t("bannerFlip", { team: team.name }),
				close: t("bannerBack"),
				seeTeam: t("bannerSeeTeam"),
			}}
		/>
	);
}
