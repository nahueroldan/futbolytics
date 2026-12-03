import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { BannerCard } from "./banner-card";

/** Lider de zona: banner vertical chico (`BannerCard`) con estrella y etiqueta. */
export function LeaderCard({
	label,
	titleId,
	team,
	points,
	played,
}: {
	label: string;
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
			icon={Star}
			iconFilled
			team={team}
			points={points}
			unit={t("championPoints", { n: points })}
			detail={t("championIn", { n: played })}
		/>
	);
}
