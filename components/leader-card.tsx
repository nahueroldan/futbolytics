import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { SummaryCard } from "./summary-card";

/** Lider de zona: `SummaryCard` (mismo sistema de diseno que el versus). */
export function LeaderCard({
	label,
	titleId,
	team,
	points,
	played,
	className,
}: {
	label: string;
	titleId: string;
	team: TeamRef;
	points: number;
	played: number;
	className?: string;
}) {
	const t = useTranslations("Home");
	return (
		<SummaryCard
			label={label}
			titleId={titleId}
			icon={Star}
			iconFilled
			team={team}
			points={points}
			unit={t("championPoints", { n: points })}
			detail={t("ptsIn", { n: played })}
			className={className}
		/>
	);
}
