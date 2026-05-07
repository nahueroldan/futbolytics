import { getTranslations } from "next-intl/server";
import { getAnnualStandings, getStandings } from "@/app/lib/data";
import { StandingsTable } from "./standings-table";

export async function StandingsCard() {
	const t = await getTranslations("Standings");
	const [zoneA, zoneB, promedios, anual] = await Promise.all([
		getStandings("A"),
		getStandings("B"),
		getStandings("Promedios - Relegation"),
		getAnnualStandings(),
	]);

	const tabs = [
		{ key: "A" as const, label: t("zoneA"), data: zoneA },
		{ key: "B" as const, label: t("zoneB"), data: zoneB },
		{ key: "promedios" as const, label: t("promedios"), data: promedios },
		{ key: "anual" as const, label: t("anual"), data: anual },
	];

	const columnLabels = {
		position: t("position"),
		team: t("team"),
		points: t("points"),
		played: t("played"),
		won: t("won"),
		drawn: t("drawn"),
		lost: t("lost"),
		goalDifference: t("goalDifference"),
	};

	return (
		<StandingsTable
			tabs={tabs}
			defaultTab="A"
			title={t("title")}
			columnLabels={columnLabels}
		/>
	);
}
