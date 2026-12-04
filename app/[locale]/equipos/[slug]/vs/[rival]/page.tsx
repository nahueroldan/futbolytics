import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { InfoDialog } from "@/components/info-dialog";
import { MatchRow } from "@/components/match-row";
import { PageHeader } from "@/components/page-header";
import { VersusZone } from "@/components/versus-zone";
import { headToHead } from "@/lib/analytics/matches";
import {
	getHeadToHeadMatches,
	getSeasonContext,
	getTeamBySlug,
} from "@/lib/data";
import { seoAlternates } from "@/lib/seo";
import { getTeamColors } from "@/lib/teams";
import { competitionLabel } from "@/lib/ui/competition-groups";
import { patternPaint } from "@/lib/ui/pattern-paint";

export const revalidate = 21600;

// Los 870 cruces se generan a demanda (ISR) en la primera visita.
export function generateStaticParams() {
	return [];
}

type Props = {
	params: Promise<{ locale: string; slug: string; rival: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, slug, rival } = await params;
	const [a, b] = await Promise.all([getTeamBySlug(slug), getTeamBySlug(rival)]);
	const t = await getTranslations({ locale, namespace: "Meta" });
	if (!a || !b) return { title: t("teamsTitle") };
	return {
		title: t("h2hTitle", { a: a.name, b: b.name }),
		description: t("h2hDescription", { a: a.name, b: b.name }),
		alternates: seoAlternates(locale, `/equipos/${slug}/vs/${rival}`),
	};
}

export default async function HeadToHeadPage({ params }: Props) {
	const { locale, slug, rival } = await params;
	setRequestLocale(locale);
	const [a, b] = await Promise.all([getTeamBySlug(slug), getTeamBySlug(rival)]);
	if (!a || !b || a.id === b.id) notFound();

	const t = await getTranslations("H2H");
	const tInfo = await getTranslations("Info");
	const [ctx, matches] = await Promise.all([
		getSeasonContext(),
		getHeadToHeadMatches(a.id, b.id),
	]);
	// Con cruces de mas de una competencia, cada partido lleva su etiqueta.
	const lang = locale === "en" ? "en" : "es";
	const multiComp = new Set(matches.map((m) => m.competitionKey)).size > 1;
	const h = headToHead(matches, a.id, b.id);
	const season = ctx?.season.name ?? "";
	const pending = matches.filter((m) => !h.matches.includes(m));
	const seg = (n: number) => (h.played ? (n / h.played) * 100 : 0);
	const paintOf = (slug: string) => {
		const c = getTeamColors(slug);
		return patternPaint(c.colors, c.pattern);
	};

	return (
		<>
			<PageHeader
				title={
					<span className="block">
						<span className="block">{a.name}</span>{" "}
						<span className="block text-3xl text-muted sm:text-4xl">vs</span>{" "}
						<span className="block">{b.name}</span>
					</span>
				}
				lead={
					<InfoDialog
						variant="note"
						title={tInfo("scopeLabel")}
						label={tInfo("scopeLabel")}
						closeLabel={tInfo("close")}
						summary={tInfo("scopeSummary", { season })}
					>
						{t("scopeNote", { season })}
					</InfoDialog>
				}
			>
				<div className="mt-4 max-w-xl">
					<VersusZone home={a} away={b} linkTeams framed />
				</div>
			</PageHeader>

			{h.played === 0 && matches.length === 0 ? (
				<EmptyState title={t("noneTitle", { season })} body={t("noneBody")} />
			) : (
				<div className="space-y-12">
					{h.played > 0 ? (
						<section aria-labelledby="bal" className="space-y-4">
							<h2 id="bal" className="display t-h2">
								{t("balance")}
							</h2>
							<div
								className="vs-balance"
								role="img"
								aria-label={t("balanceAria", {
									a: a.name,
									winsA: h.winsA,
									draws: h.draws,
									b: b.name,
									winsB: h.winsB,
								})}
							>
								<span
									style={{
										width: `${seg(h.winsA)}%`,
										background: paintOf(a.slug),
									}}
								/>
								<span
									className="bg-line"
									style={{ width: `${seg(h.draws)}%` }}
								/>
								<span
									style={{
										width: `${seg(h.winsB)}%`,
										background: paintOf(b.slug),
									}}
								/>
							</div>
							<dl className="grid grid-cols-3 gap-4 text-sm">
								<div>
									<dt className="text-muted">
										<span
											aria-hidden="true"
											className="mr-1.5 inline-block size-2.5 rounded-sm"
											style={{ background: getTeamColors(a.slug).primary }}
										/>
										{t("winsOf", { team: a.name })}
									</dt>
									<dd className="display num t-stat">{h.winsA}</dd>
								</div>
								<div>
									<dt className="text-muted">
										<span
											aria-hidden="true"
											className="mr-1.5 inline-block size-2.5 bg-line"
										/>
										{t("draws")}
									</dt>
									<dd className="display num t-stat">{h.draws}</dd>
								</div>
								<div>
									<dt className="text-muted">
										<span
											aria-hidden="true"
											className="mr-1.5 inline-block size-2.5 rounded-sm"
											style={{ background: getTeamColors(b.slug).primary }}
										/>
										{t("winsOf", { team: b.name })}
									</dt>
									<dd className="display num t-stat">{h.winsB}</dd>
								</div>
							</dl>
							<p className="text-lg">
								{t("goals", {
									a: a.name,
									ga: h.goalsA,
									b: b.name,
									gb: h.goalsB,
									played: h.played,
								})}
							</p>
						</section>
					) : null}

					<section aria-labelledby="part">
						<h2 id="part" className="display t-h2 mb-2">
							{t("matches")}
						</h2>
						<ul className="match-list">
							{[...pending.reverse(), ...h.matches].map((m) => (
								<MatchRow
									key={m.id}
									match={m}
									perspective={a.id}
									showStage={
										multiComp
											? competitionLabel(m.competitionKey, lang)
											: undefined
									}
								/>
							))}
						</ul>
						<InfoDialog
							variant="note"
							title={tInfo("perspectiveLabel")}
							label={tInfo("perspectiveLabel")}
							closeLabel={tInfo("close")}
							summary={tInfo("perspectiveSummary", { team: a.name })}
							className="mt-3 text-sm text-muted"
						>
							<p>{t("perspectiveNote", { team: a.name })}</p>
						</InfoDialog>
					</section>
				</div>
			)}
		</>
	);
}
