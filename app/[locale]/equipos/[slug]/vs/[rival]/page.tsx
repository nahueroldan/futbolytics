import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { MatchRow } from "@/components/match-row";
import { PageHeader } from "@/components/page-header";
import { TeamBadge } from "@/components/team-badge";
import { headToHead } from "@/lib/analytics/matches";
import {
	getHeadToHeadMatches,
	getLastSuccessfulSync,
	getSeasonContext,
	getTeamBySlug,
} from "@/lib/data";
import { Link } from "@/lib/i18n";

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
	};
}

export default async function HeadToHeadPage({ params }: Props) {
	const { locale, slug, rival } = await params;
	setRequestLocale(locale);
	const [a, b] = await Promise.all([getTeamBySlug(slug), getTeamBySlug(rival)]);
	if (!a || !b || a.id === b.id) notFound();

	const t = await getTranslations("H2H");
	const [ctx, matches, syncedAt] = await Promise.all([
		getSeasonContext(),
		getHeadToHeadMatches(a.id, b.id),
		getLastSuccessfulSync(),
	]);
	const h = headToHead(matches, a.id, b.id);
	const season = ctx?.season.name ?? "";
	const pending = matches.filter((m) => !h.matches.includes(m));
	const seg = (n: number) => (h.played ? (n / h.played) * 100 : 0);

	return (
		<>
			<PageHeader
				title={
					<span className="block">
						<span className="block">{a.name}</span>
						<span className="block text-3xl text-muted sm:text-4xl">vs</span>
						<span className="block">{b.name}</span>
					</span>
				}
				lead={t("scopeNote", { season })}
				syncedAt={syncedAt}
			>
				<p className="mt-4 flex gap-3">
					<Link
						href={`/equipos/${a.slug}`}
						className="flex items-center gap-2 font-semibold underline"
					>
						<TeamBadge
							slug={a.slug}
							name={a.name}
							shortCode={a.shortCode}
							size="sm"
						/>
						{a.name}
					</Link>
					<Link
						href={`/equipos/${b.slug}`}
						className="flex items-center gap-2 font-semibold underline"
					>
						<TeamBadge
							slug={b.slug}
							name={b.name}
							shortCode={b.shortCode}
							size="sm"
						/>
						{b.name}
					</Link>
				</p>
			</PageHeader>

			{h.played === 0 && matches.length === 0 ? (
				<EmptyState title={t("noneTitle", { season })} body={t("noneBody")} />
			) : (
				<div className="space-y-12">
					{h.played > 0 ? (
						<section aria-labelledby="bal" className="space-y-4">
							<h2 id="bal" className="display text-4xl">
								{t("balance")}
							</h2>
							<div
								className="flex h-12 overflow-hidden border border-line text-sm font-bold"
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
									className="flex items-center justify-center bg-pitch text-chalk"
									style={{ width: `${seg(h.winsA)}%` }}
								>
									{h.winsA > 0 ? h.winsA : ""}
								</span>
								<span
									className="flex items-center justify-center bg-line text-ink"
									style={{ width: `${seg(h.draws)}%` }}
								>
									{h.draws > 0 ? h.draws : ""}
								</span>
								<span
									className="flex items-center justify-center bg-accent text-paper"
									style={{ width: `${seg(h.winsB)}%` }}
								>
									{h.winsB > 0 ? h.winsB : ""}
								</span>
							</div>
							<dl className="grid grid-cols-3 gap-4 text-sm">
								<div>
									<dt className="text-muted">
										<span
											aria-hidden="true"
											className="mr-1.5 inline-block size-2.5 bg-pitch"
										/>
										{t("winsOf", { team: a.name })}
									</dt>
									<dd className="display num text-4xl">{h.winsA}</dd>
								</div>
								<div>
									<dt className="text-muted">
										<span
											aria-hidden="true"
											className="mr-1.5 inline-block size-2.5 bg-line"
										/>
										{t("draws")}
									</dt>
									<dd className="display num text-4xl">{h.draws}</dd>
								</div>
								<div>
									<dt className="text-muted">
										<span
											aria-hidden="true"
											className="mr-1.5 inline-block size-2.5 bg-accent"
										/>
										{t("winsOf", { team: b.name })}
									</dt>
									<dd className="display num text-4xl">{h.winsB}</dd>
								</div>
							</dl>
							<p className="num text-lg">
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
						<h2 id="part" className="display mb-2 text-4xl">
							{t("matches")}
						</h2>
						<ul>
							{[...pending.reverse(), ...h.matches].map((m) => (
								<MatchRow key={m.id} match={m} perspective={a.id} />
							))}
						</ul>
						<p className="mt-3 text-sm text-muted">
							{t("perspectiveNote", { team: a.name })}
						</p>
					</section>
				</div>
			)}
		</>
	);
}
