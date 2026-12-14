import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Margin } from "@/lib/analytics/champion";
import type { TeamRef } from "@/lib/data/types";
import { BannerCard } from "./banner-card";

/**
 * Banner del lider de la tabla anual (estrella), cuando todavia no hay campeon
 * de Liga. Banner vertical protagonista (`BannerCard`, variante hero); el
 * titulo es la frase grande en Anton. El campeon de Liga ya no pasa por aca:
 * es un `ChampionBanner`, igual a los de Apertura y Clausura.
 */
export function ChampionCard({
	label,
	team,
	points,
	played,
	margin,
}: {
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
			titleId="annual-title"
			icon={<Star className="fill-current" />}
			team={team}
			points={points}
			unit={t("championPoints", { n: points })}
			flip={{
				short: t("annualShort"),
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
