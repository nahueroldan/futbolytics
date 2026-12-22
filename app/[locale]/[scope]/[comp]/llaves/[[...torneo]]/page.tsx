import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BracketView } from "@/components/bracket";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { PillNav } from "@/components/pill-nav";
import { buildBracket } from "@/lib/analytics/bracket";
import {
	competitionKey,
	compHref,
	getCompetitionByKey,
	routeCompetition,
	usesCupLayout,
} from "@/lib/competitions";
import { getCurrentTournament, getPlayoffMatches } from "@/lib/data";
import { seoAlternates } from "@/lib/seo";
import { parseTournament, TOURNAMENTS } from "@/lib/tournaments";
import { CupBracket } from "./cup-bracket";

export const revalidate = 21600;

type Props = {
	params: Promise<{
		locale: string;
		scope: string;
		comp: string;
		torneo?: string[];
	}>;
};

/** `/llaves` muestra el torneo en curso; `/llaves/apertura` y `/llaves/clausura`, el elegido. */
function parseParam(torneo: string[] | undefined) {
	if (!torneo || torneo.length === 0) return { ok: true as const, id: null };
	const id = torneo.length === 1 ? parseTournament(torneo[0]) : null;
	return id ? { ok: true as const, id } : { ok: false as const, id: null };
}

export function generateStaticParams({
	params,
}: {
	params: { scope: string; comp: string };
}) {
	// Una copa tiene un solo cuadro (sin Apertura/Clausura): solo `/llaves`.
	const catalogEntry = getCompetitionByKey(`${params.scope}/${params.comp}`);
	if (catalogEntry && usesCupLayout(catalogEntry))
		return [{ torneo: [] as string[] }];
	const views: string[][] = [[], ...TOURNAMENTS.map((t) => [t])];
	return views.map((torneo) => ({ torneo }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, scope, comp, torneo } = await params;
	const found = routeCompetition(scope, comp, "llaves");
	if (!found) return {};
	const compKey = competitionKey(found);
	if (usesCupLayout(found)) {
		if (torneo && torneo.length > 0) return {};
		const tc = await getTranslations({ locale, namespace: "Meta" });
		const values = { competition: found.name[locale === "en" ? "en" : "es"] };
		return {
			title: tc("cupBracketTitle", values),
			description: tc("cupBracketDescription", values),
			alternates: seoAlternates(locale, compHref(compKey, "llaves")),
		};
	}
	const parsed = parseParam(torneo);
	if (!parsed.ok) return {};
	const id = parsed.id ?? (await getCurrentTournament(compKey));
	const t = await getTranslations({ locale, namespace: "Meta" });
	const tB = await getTranslations({ locale, namespace: "Bracket" });
	const values = { torneo: tB(id) };
	return {
		title: t("bracketTitle", values),
		description: t("bracketDescription", values),
		alternates: seoAlternates(
			locale,
			compHref(compKey, "llaves", ...(torneo ?? [])),
		),
	};
}

export default async function BracketPage({ params }: Props) {
	const { locale, scope, comp, torneo } = await params;
	setRequestLocale(locale);
	const found = routeCompetition(scope, comp, "llaves");
	if (!found) notFound();
	const compKey = competitionKey(found);
	if (usesCupLayout(found)) {
		if (torneo && torneo.length > 0) notFound();
		return <CupBracket competition={found} />;
	}
	const parsed = parseParam(torneo);
	if (!parsed.ok) notFound();

	const t = await getTranslations("Bracket");
	const tInfo = await getTranslations("Info");
	const current = await getCurrentTournament(compKey);
	const id = parsed.id ?? current;
	const matches = await getPlayoffMatches(id, compKey);
	const bracket = buildBracket(matches);
	const name = t(id);

	const items = TOURNAMENTS.map((x) => ({
		href: compHref(compKey, "llaves", x),
		label: t(x),
		current: x === id,
	}));

	return (
		<>
			<h1 className="sr-only">{t("title")}</h1>
			<div className="space-y-6">
				<PillNav label={t("tournamentLabel")} items={items} />
				{bracket.rounds.length === 0 ? (
					<EmptyState
						title={t("emptyTitle", { torneo: name })}
						body={t("emptyBody")}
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
								<li>{t("legendPenalties")}</li>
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
