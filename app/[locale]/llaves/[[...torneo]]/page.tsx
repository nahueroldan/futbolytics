import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BracketView } from "@/components/bracket";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { PillNav } from "@/components/pill-nav";
import { buildBracket } from "@/lib/analytics/bracket";
import { getCurrentTournament, getPlayoffMatches } from "@/lib/data";
import { routing } from "@/lib/i18n";
import { joinPath, seoAlternates } from "@/lib/seo";
import { parseTournament, TOURNAMENTS } from "@/lib/tournaments";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; torneo?: string[] }> };

/** `/llaves` muestra el torneo en curso; `/llaves/apertura` y `/llaves/clausura`, el elegido. */
function parseParam(torneo: string[] | undefined) {
	if (!torneo || torneo.length === 0) return { ok: true as const, id: null };
	const id = torneo.length === 1 ? parseTournament(torneo[0]) : null;
	return id ? { ok: true as const, id } : { ok: false as const, id: null };
}

export function generateStaticParams() {
	const views: string[][] = [[], ...TOURNAMENTS.map((t) => [t])];
	return routing.locales.flatMap((locale) =>
		views.map((torneo) => ({ locale, torneo })),
	);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, torneo } = await params;
	const parsed = parseParam(torneo);
	if (!parsed.ok) return {};
	const id = parsed.id ?? (await getCurrentTournament());
	const t = await getTranslations({ locale, namespace: "Meta" });
	const tB = await getTranslations({ locale, namespace: "Bracket" });
	const values = { torneo: tB(id) };
	return {
		title: t("bracketTitle", values),
		description: t("bracketDescription", values),
		alternates: seoAlternates(locale, `/llaves${joinPath(torneo)}`),
	};
}

export default async function BracketPage({ params }: Props) {
	const { locale, torneo } = await params;
	setRequestLocale(locale);
	const parsed = parseParam(torneo);
	if (!parsed.ok) notFound();

	const t = await getTranslations("Bracket");
	const tInfo = await getTranslations("Info");
	const current = await getCurrentTournament();
	const id = parsed.id ?? current;
	const matches = await getPlayoffMatches(id);
	const bracket = buildBracket(matches);
	const name = t(id);

	const items = TOURNAMENTS.map((x) => ({
		href: `/llaves/${x}`,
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
