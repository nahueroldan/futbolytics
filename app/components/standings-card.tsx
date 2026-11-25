import { getTranslations } from "next-intl/server";
import {
	getAnnualStandings,
	getRelegationStandings,
	getStandings,
} from "@/app/lib/data";
import { StandingsTable } from "./standings-table";

export async function StandingsCard() {
	const t = await getTranslations("Standings");
	const [zoneA, zoneB, promedios, anual] = await Promise.all([
		getStandings("A"),
		getStandings("B"),
		getRelegationStandings(),
		getAnnualStandings(),
	]);

	// Zonas y anual siempre; promedios solo si hay datos (si no, no se muestra la pestaña).
	const tabs = [
		{ key: "A", label: t("zoneA"), data: zoneA },
		{ key: "B", label: t("zoneB"), data: zoneB },
		...(promedios.length > 0
			? [{ key: "promedios", label: t("promedios"), data: promedios }]
			: []),
		{ key: "anual", label: t("anual"), data: anual },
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
