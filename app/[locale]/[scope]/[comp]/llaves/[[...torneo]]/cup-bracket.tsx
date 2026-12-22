import { getLocale, getTranslations } from "next-intl/server";
import { BracketView } from "@/components/bracket";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { buildBracket, trimEmptyLeadingRounds } from "@/lib/analytics/bracket";
import { type Competition, competitionKey } from "@/lib/competitions";
import { getCupKnockoutMatches } from "@/lib/data";

/**
 * Llaves de una copa: octavos, cuartos y semifinales de ida y vuelta mas la
 * final, en un solo cuadro (sin Apertura/Clausura, asi que no hay selector).
 */
export async function CupBracket({
	competition,
}: {
	competition: Competition;
}) {
	const t = await getTranslations("Bracket");
	const tInfo = await getTranslations("Info");
	const locale = (await getLocale()) === "en" ? "en" : "es";
	const name = competition.name[locale];
	const bracket = trimEmptyLeadingRounds(
		buildBracket(await getCupKnockoutMatches(competitionKey(competition))),
	);

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-6">
				{bracket.rounds.length === 0 ? (
					<EmptyState
						title={t("cupEmptyTitle", { competition: name })}
						body={t("cupEmptyBody")}
					/>
				) : (
					<>
						<BracketView
							bracket={bracket}
							label={t("bracketLabel", { torneo: name })}
						/>
						<InfoDialog
							variant="note"
							wideTitle
							title={t("legendHeading")}
							label={tInfo("bracketLabel")}
							closeLabel={tInfo("close")}
							summary={t("legendHeading")}
							className="space-y-1 text-sm text-muted"
						>
							<ul className="max-w-[70ch] list-disc space-y-1 pl-5">
								<li>{t("legendWinner")}</li>
								<li>{t("legendLegs")}</li>
								<li>{t("legendTbc")}</li>
								<li>{t("legendTz")}</li>
							</ul>
						</InfoDialog>
					</>
				)}
			</div>
		</>
	);
}
