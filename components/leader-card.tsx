import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { BannerCard } from "./banner-card";

/**
 * Lider de zona: banner vertical chico (`BannerCard`) con estrella y etiqueta.
 * En movil gira: el frente lleva "Zona A" y el dorso los puntos y el enlace.
 */
export function LeaderCard({
	label,
	zone,
	titleId,
	team,
	points,
	played,
}: {
	label: string;
	zone: string;
	titleId: string;
	team: TeamRef;
	points: number;
	played: number;
}) {
	const t = useTranslations("Home");
	return (
		<BannerCard
			variant="leader"
			title={label}
			titleId={titleId}
			icon={<Star className="fill-current" />}
			team={team}
			points={points}
			unit={t("championPoints", { n: points })}
			detail={t("championIn", { n: played })}
			flip={{
				short: t("zoneShort", { zone }),
				open: t("bannerFlip", { team: team.name }),
				close: t("bannerBack"),
				seeTeam: t("bannerSeeTeam"),
			}}
		/>
	);
}
