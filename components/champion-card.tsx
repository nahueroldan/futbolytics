import { Star, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Margin } from "@/lib/analytics/champion";
import type { TeamRef } from "@/lib/data/types";
import { BannerCard } from "./banner-card";

/**
 * Banner principal del inicio: campeon de liga (art. 24.2, trofeo con halo y
 * flotacion del escudo) o, sin campeon, lider de la tabla anual (estrella).
 * Banner vertical protagonista (`BannerCard`, variante hero); el titulo es la
 * frase grande en Anton.
 */
export function ChampionCard({
	champion,
	label,
	team,
	points,
	played,
	margin,
}: {
	champion: boolean;
	label: string;
	team: TeamRef;
	points: number;
	played: number;
	margin: Margin | null;
}) {
	const t = useTranslations("Home");
	return (
		<BannerCard
			variant="hero"
			title={label}
			titleId={champion ? "champion-title" : "annual-title"}
			icon={champion ? <Trophy /> : <Star className="fill-current" />}
			team={team}
			points={points}
			unit={t("championPoints", { n: points })}
			champion={champion}
			flip={{
				short: champion ? t("championShort") : t("annualShort"),
				open: t("bannerFlip", { team: team.name }),
				close: t("bannerBack"),
				seeTeam: t("bannerSeeTeam"),
			}}
			detail={
				<>
					{t("championIn", { n: played })}
					{margin && margin.diff > 0 ? (
						<>
							<span aria-hidden="true"> · </span>
							{t("championAhead", { n: margin.diff, team: margin.rival.name })}
						</>
					) : null}
				</>
			}
		/>
	);
}
