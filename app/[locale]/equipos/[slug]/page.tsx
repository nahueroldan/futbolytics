import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { type Column, DataTable } from "@/components/data-table";
import { FavoriteButton } from "@/components/favorite-button";
import { FormStrip } from "@/components/form-strip";
import { InfoDialog } from "@/components/info-dialog";
import { MatchCard } from "@/components/match-card";
import { MatchRow } from "@/components/match-row";
import { PageHeader } from "@/components/page-header";
import { TeamBadge } from "@/components/team-badge";
import {
	isPlayed,
	type Record5,
	recentForm,
	teamRecord,
} from "@/lib/analytics/matches";
import {
	getAnnualStandings,
	getTeamBySlug,
	getTeamMatches,
	getTeams,
	getZoneStandings,
} from "@/lib/data";
import { Link, routing } from "@/lib/i18n";
import { seoAlternates } from "@/lib/seo";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateStaticParams() {
	const teams = await getTeams();
	return routing.locales.flatMap((locale) =>
		teams.map((t) => ({ locale, slug: t.slug })),
	);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale, slug } = await params;
	const team = await getTeamBySlug(slug);
	const t = await getTranslations({ locale, namespace: "Meta" });
	if (!team) return { title: t("teamsTitle") };
	return {
		title: team.name,
		description: t("teamDescription", { team: team.name }),
		alternates: seoAlternates(locale, `/equipos/${slug}`),
	};
}

interface RecordRow {
	key: string;
	label: string;
	rec: Record5;
}

export default async function TeamPage({ params }: Props) {
	const { locale, slug } = await params;
	setRequestLocale(locale);
	const team = await getTeamBySlug(slug);
	if (!team) notFound();

	const t = await getTranslations("Team");
	const tT = await getTranslations("Tables");
	const tInfo = await getTranslations("Info");
	const [matches, zones, annual, teams] = await Promise.all([
		getTeamMatches(team.id),
		getZoneStandings(),
		getAnnualStandings(),
		getTeams(),
	]);

	const zone = zones.find((r) => r.team.id === team.id);
	const ann = annual.find((r) => r.team.id === team.id);
	const played = matches.filter(isPlayed);
	const upcoming = matches.filter((m) => !isPlayed(m)).slice(0, 5);
	const last = [...played].reverse().slice(0, 5);
	const next = upcoming[0];
	const restUpcoming =
		next?.status === "scheduled" ? upcoming.slice(1) : upcoming;
	const nextRival = next
		? next.homeId === team.id
			? next.away
			: next.home
		: null;

	const records: RecordRow[] = [
		{
			key: "l5",
			label: t("last5"),
			rec: teamRecord(matches, team.id, { last: 5 }),
		},
		{
			key: "l10",
			label: t("last10"),
			rec: teamRecord(matches, team.id, { last: 10 }),
		},
		{
			key: "home",
			label: t("home"),
			rec: teamRecord(matches, team.id, { venue: "home" }),
		},
		{
			key: "away",
			label: t("away"),
			rec: teamRecord(matches, team.id, { venue: "away" }),
		},
		{ key: "all", label: t("season"), rec: teamRecord(matches, team.id) },
	];

	const col = (
		key: string,
		header: string,
		title: string,
		cell: (r: Record5) => string | number,
	): Column<RecordRow> => ({
		key,
		header,
		title,
		align: "right",
		cell: (r) => cell(r.rec),
	});
	const columns: Column<RecordRow>[] = [
		{
			key: "label",
			header: t("scope"),
			rowHeader: true,
			sticky: "0",
			stickyLast: true,
			className: "min-w-32 font-semibold",
			cell: (r) => r.label,
		},
		col("pj", tT("played"), tT("playedLong"), (r) => r.played),
		col("w", tT("won"), tT("wonLong"), (r) => r.won),
		col("d", tT("drawn"), tT("drawnLong"), (r) => r.drawn),
		col("l", tT("lost"), tT("lostLong"), (r) => r.lost),
		col("gf", tT("gf"), tT("gfLong"), (r) => r.goalsFor),
		col("ga", tT("ga"), tT("gaLong"), (r) => r.goalsAgainst),
		col("pts", tT("pts"), tT("ptsLong"), (r) => r.points),
	];

	return (
		<>
			<PageHeader
				title={
					<span className="flex items-center gap-4">
						<TeamBadge
							slug={team.slug}
							name={team.name}
							shortCode={team.shortCode}
							size="lg"
						/>
						<span>{team.name}</span>
					</span>
				}
			>
				<div className="mt-4">
					<FavoriteButton slug={team.slug} name={team.name} />
				</div>
				<ul className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
					{zone ? (
						<li>
							<p className="text-sm text-muted">
								{t("zoneLabel", { zone: zone.group ?? "" })}
							</p>
							<p className="display num t-stat">
								{t("position", { n: zone.position })}
								<span className="ml-2 text-xl text-muted">
									{t("pts", { n: zone.points })}
								</span>
							</p>
						</li>
					) : null}
					{ann ? (
						<li>
							<p className="text-sm text-muted">{t("annualLabel")}</p>
							<p className="display num t-stat">
								{t("position", { n: ann.position })}
								<span className="ml-2 text-xl text-muted">
									{t("pts", { n: ann.points })}
								</span>
							</p>
						</li>
					) : null}
					<li>
						<p className="text-sm text-muted">{t("form5")}</p>
						<div className="mt-1.5">
							<FormStrip results={recentForm(matches, team.id, 5)} size="md" />
						</div>
					</li>
				</ul>
			</PageHeader>

			<div className="space-y-12">
				<section aria-labelledby="rend" className="space-y-3">
					<h2 id="rend" className="display t-h2">
						{t("performance")}
					</h2>
					{played.length ? (
						<DataTable
							caption={t("performanceCaption", { team: team.name })}
							columns={columns}
							rows={records}
							rowKey={(r) => r.key}
						/>
					) : (
						<p className="text-muted">{t("noMatches")}</p>
					)}
					<InfoDialog
						variant="note"
						title={tInfo("performanceLabel")}
						label={tInfo("performanceLabel")}
						closeLabel={tInfo("close")}
						summary={tInfo("performanceSummary")}
						className="text-sm text-muted"
					>
						<p>{t("performanceNote")}</p>
					</InfoDialog>
				</section>

				<div className="grid gap-10 lg:grid-cols-2">
					<section aria-labelledby="ult">
						<h2 id="ult" className="display t-h2 mb-2">
							{t("lastMatches")}
						</h2>
						{last.length ? (
							<ul className="match-list">
								{last.map((m) => (
									<MatchRow
										key={m.id}
										match={m}
										perspective={team.id}
										stacked
									/>
								))}
							</ul>
						) : (
							<p className="text-muted">{t("noMatches")}</p>
						)}
					</section>
					<section aria-labelledby="prox">
						<h2 id="prox" className="display t-h2 mb-2">
							{t("nextMatches")}
						</h2>
						{upcoming.length ? (
							<div className="space-y-3">
								{next?.status === "scheduled" ? (
									<MatchCard match={next} />
								) : null}
								{restUpcoming.length ? (
									<ul className="match-list">
										{restUpcoming.map((m) => (
											<MatchRow
												key={m.id}
												match={m}
												perspective={team.id}
												stacked
											/>
										))}
									</ul>
								) : null}
							</div>
						) : (
							<p className="text-muted">{t("noUpcoming")}</p>
						)}
					</section>
				</div>

				<section aria-labelledby="h2h" className="space-y-3">
					<h2 id="h2h" className="display t-h2">
						{t("h2hHeading")}
					</h2>
					{nextRival ? (
						<p>
							<Link
								href={`/equipos/${team.slug}/vs/${nextRival.slug}`}
								className="font-semibold underline"
							>
								{t("h2hNext", { rival: nextRival.name })}
							</Link>
						</p>
					) : null}
					<ul className="flex flex-wrap gap-2">
						{teams
							.filter((o) => o.id !== team.id)
							.map((o) => (
								<li key={o.id}>
									<Link
										href={`/equipos/${team.slug}/vs/${o.slug}`}
										className="pill-link no-underline"
									>
										{o.name}
									</Link>
								</li>
							))}
					</ul>
				</section>
			</div>
		</>
	);
}
