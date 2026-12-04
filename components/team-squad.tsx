import { getTranslations } from "next-intl/server";
import type { CSSProperties, ReactNode } from "react";
import type { SquadPlayer, TeamRef } from "@/lib/data";
import { getTeamColors } from "@/lib/teams";
import { barPaint, patternPaint } from "@/lib/ui/pattern-paint";
import {
	ageFromBirth,
	groupAbbr,
	groupSquad,
	heightLabel,
	type SeasonStats,
	type SquadGroup,
	statValue,
	weightLabel,
} from "@/lib/ui/squad";
import { type Column, DataTable } from "./data-table";
import { InfoDialog } from "./info-dialog";
import { PlayerAvatar } from "./player-avatar";

/**
 * Plantel: jugadores agrupados por posicion con dorsal, edad, altura, peso y las
 * stats de temporada (derivadas de las alineaciones). Desde 1024px es una tabla
 * por grupo (estilo de las tablas: placa oscura, mono, barra del club); por debajo,
 * cartas apiladas compactas, sin scroll horizontal. Sin stats: `—`.
 */

interface StatDef {
	/** Clave de mensaje en `Team.squad.cols`. */
	msg: string;
	key: keyof SeasonStats;
	/** Entra en la carta movil (las demas solo en la tabla). */
	mobile: boolean;
}

const COMMON: StatDef[] = [
	{ msg: "pj", key: "played", mobile: true },
	{ msg: "starts", key: "starts", mobile: true },
	{ msg: "min", key: "minutes", mobile: true },
	{ msg: "g", key: "goals", mobile: true },
	{ msg: "a", key: "assists", mobile: true },
	{ msg: "yc", key: "yellowCards", mobile: true },
	{ msg: "rc", key: "redCards", mobile: true },
];

/** Los arqueros llevan atajadas; el resto remates y remates al arco. */
function statDefs(isKeeper: boolean): StatDef[] {
	return isKeeper
		? [
				...COMMON,
				{ msg: "saves", key: "saves", mobile: true },
				{ msg: "fouls", key: "fouls", mobile: false },
			]
		: [
				...COMMON,
				{ msg: "shots", key: "shots", mobile: true },
				{ msg: "sot", key: "shotsOnTarget", mobile: false },
				{ msg: "fouls", key: "fouls", mobile: false },
			];
}

type Translate = Awaited<ReturnType<typeof getTranslations>>;

function Value({ text, noStat }: { text: string; noStat: string }) {
	if (text !== "—") return <>{text}</>;
	return (
		<>
			<span aria-hidden="true">—</span>
			<span className="sr-only">{noStat}</span>
		</>
	);
}

function metaOf(
	p: SquadPlayer,
	t: Translate,
	lang: "es" | "en",
	now: Date,
): string[] {
	const age = ageFromBirth(p.dateOfBirth, now);
	return [
		age === null ? null : t("squad.years", { n: age }),
		heightLabel(p.heightCm, lang),
		weightLabel(p.weightKg),
	].filter((x): x is string => x !== null);
}

export async function TeamSquadSection({
	team,
	players,
	locale,
}: {
	team: TeamRef;
	players: SquadPlayer[];
	locale: string;
}) {
	const t = await getTranslations("Team");
	const tInfo = await getTranslations("Info");
	const lang = locale === "en" ? "en" : "es";
	const colors = getTeamColors(team.slug);
	const now = new Date();
	const groups = groupSquad(players);

	if (groups.length === 0)
		return <p className="text-muted">{t("squad.empty")}</p>;

	const bar = barPaint(colors.colors);
	const headStyle = {
		"--squad-paint": patternPaint(colors.colors, colors.pattern),
	} as CSSProperties;

	const legend = statDefs(false).concat(
		statDefs(true).filter((d) => d.msg === "saves"),
	);

	return (
		<div className="space-y-6">
			{groups.map((g) => (
				<GroupBlock
					key={g.key}
					group={g}
					team={team}
					t={t}
					lang={lang}
					now={now}
					bar={bar}
					headStyle={headStyle}
					colors={colors}
					noStat={t("squad.noStat")}
				/>
			))}
			<InfoDialog
				variant="note"
				title={tInfo("squadLabel")}
				label={tInfo("squadLabel")}
				closeLabel={tInfo("close")}
				summary={tInfo("squadSummary")}
				className="space-y-3 text-sm text-muted"
			>
				<p>{t("squad.note")}</p>
				<dl className="squad-legend">
					{legend.map((d) => (
						<div key={d.msg}>
							<dt>{t(`squad.cols.${d.msg}`)}</dt>
							<dd>{t(`squad.cols.${d.msg}Long`)}</dd>
						</div>
					))}
				</dl>
			</InfoDialog>
		</div>
	);
}

function GroupBlock({
	group,
	team,
	t,
	lang,
	now,
	bar,
	headStyle,
	colors,
	noStat,
}: {
	group: SquadGroup<SquadPlayer>;
	team: TeamRef;
	t: Translate;
	lang: "es" | "en";
	now: Date;
	bar: string;
	headStyle: CSSProperties;
	colors: ReturnType<typeof getTeamColors>;
	noStat: string;
}) {
	const isKeeper = group.key === "GK";
	const defs = statDefs(isKeeper);
	const abbr = groupAbbr(group.key === "UNK" ? null : group.key, lang);
	const groupName = t(`squad.groups.${group.key}`);
	const headingId = `squad-${group.key}`;

	const columns: Column<SquadPlayer>[] = [
		{
			key: "shirt",
			header: t("squad.cols.number"),
			title: t("squad.cols.number"),
			align: "right",
			cell: (p) => p.shirt ?? "—",
		},
		{
			key: "player",
			header: t("squad.cols.player"),
			rowHeader: true,
			className: "min-w-44",
			cell: (p) => (
				<span className="flex items-center gap-2.5">
					<PlayerAvatar colors={colors} label={abbr} size="sm" />
					<span className="font-semibold">{p.name}</span>
				</span>
			),
		},
		{
			key: "age",
			header: t("squad.cols.age"),
			align: "right",
			cell: (p) => ageFromBirth(p.dateOfBirth, now) ?? "—",
		},
		{
			key: "height",
			header: t("squad.cols.height"),
			title: t("squad.cols.heightLong"),
			align: "right",
			cell: (p) => heightLabel(p.heightCm, lang) ?? "—",
		},
		{
			key: "weight",
			header: t("squad.cols.weight"),
			align: "right",
			cell: (p) => weightLabel(p.weightKg) ?? "—",
		},
		...defs.map(
			(d): Column<SquadPlayer> => ({
				key: d.msg,
				header: t(`squad.cols.${d.msg}`),
				title: t(`squad.cols.${d.msg}Long`),
				align: "right",
				cell: (p) => <Value text={statValue(p.stats, d.key)} noStat={noStat} />,
			}),
		),
	];

	return (
		<section aria-labelledby={headingId} className="space-y-2">
			<h3 id={headingId} className="squad-head" style={headStyle}>
				<span className="display t-h4">{groupName}</span>
				<span className="squad-head-count num">
					{t("squad.count", { n: group.players.length })}
				</span>
			</h3>
			<div className="hidden lg:block">
				<DataTable
					caption={t("squad.caption", { group: groupName, team: team.name })}
					columns={columns}
					rows={group.players}
					rowKey={(p) => p.id}
					rowPaint={() => bar}
				/>
			</div>
			<ul className="squad-cards lg:hidden">
				{group.players.map((p) => (
					<PlayerCard
						key={p.id}
						player={p}
						t={t}
						lang={lang}
						now={now}
						bar={bar}
						colors={colors}
						abbr={abbr}
						defs={defs.filter((d) => d.mobile)}
						noStat={noStat}
					/>
				))}
			</ul>
		</section>
	);
}

function PlayerCard({
	player: p,
	t,
	lang,
	now,
	bar,
	colors,
	abbr,
	defs,
	noStat,
}: {
	player: SquadPlayer;
	t: Translate;
	lang: "es" | "en";
	now: Date;
	bar: string;
	colors: ReturnType<typeof getTeamColors>;
	abbr: string;
	defs: StatDef[];
	noStat: string;
}): ReactNode {
	const meta = metaOf(p, t, lang, now);
	const style = { "--row-paint": bar } as CSSProperties;
	return (
		<li className="pcard" style={style}>
			<div className="pcard-head">
				<PlayerAvatar colors={colors} label={abbr} size="md" />
				<div className="min-w-0 flex-1">
					<p className="pcard-name">{p.name}</p>
					{meta.length ? (
						<p className="pcard-meta">{meta.join(" · ")}</p>
					) : null}
				</div>
				<p className="pcard-shirt num">
					<span aria-hidden="true">{p.shirt ?? "—"}</span>
					<span className="sr-only">
						{p.shirt === null
							? t("squad.noShirt")
							: t("squad.shirt", { n: p.shirt })}
					</span>
				</p>
			</div>
			<dl className="pcard-stats">
				{defs.map((d) => (
					<div key={d.msg}>
						<dt>
							<span aria-hidden="true">{t(`squad.cols.${d.msg}`)}</span>
							<span className="sr-only">{t(`squad.cols.${d.msg}Long`)}</span>
						</dt>
						<dd className="num">
							<Value text={statValue(p.stats, d.key)} noStat={noStat} />
						</dd>
					</div>
				))}
			</dl>
		</li>
	);
}
