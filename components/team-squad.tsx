import { ChevronDown } from "lucide-react";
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
	squadOpenByDefault,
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
 * cada grupo es un bloque plegable (`<details>` nativo: sin JS, el contenido
 * plegado no esta en el arbol de accesibilidad ni en el orden de tab) con una
 * fila compacta por jugador que tambien se despliega. Sin scroll horizontal.
 * Sin stats: `—`.
 */

/** Stats visibles en la fila movil y, en el detalle, el resto (por rol). */
const ROW_KEYS_FIELD = ["pj", "min", "g", "a"];
const ROW_KEYS_KEEPER = ["pj", "min", "saves"];

interface StatDef {
	/** Clave de mensaje en `Team.squad.cols`. */
	msg: string;
	key: keyof SeasonStats;
}

const COMMON: StatDef[] = [
	{ msg: "pj", key: "played" },
	{ msg: "starts", key: "starts" },
	{ msg: "min", key: "minutes" },
	{ msg: "g", key: "goals" },
	{ msg: "a", key: "assists" },
	{ msg: "yc", key: "yellowCards" },
	{ msg: "rc", key: "redCards" },
];

/** Los arqueros llevan atajadas; el resto remates y remates al arco. */
function statDefs(isKeeper: boolean): StatDef[] {
	return isKeeper
		? [
				...COMMON,
				{ msg: "saves", key: "saves" },
				{ msg: "fouls", key: "fouls" },
			]
		: [
				...COMMON,
				{ msg: "shots", key: "shots" },
				{ msg: "sot", key: "shotsOnTarget" },
				{ msg: "fouls", key: "fouls" },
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
	const openByDefault = squadOpenByDefault(players.length);
	const headStyle = {
		"--squad-paint": patternPaint(colors.colors, colors.pattern),
	} as CSSProperties;

	const legend = statDefs(false).concat(
		statDefs(true).filter((d) => d.msg === "saves"),
	);

	return (
		<div className="space-y-3 lg:space-y-6">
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
					openByDefault={openByDefault}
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
	openByDefault,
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
	openByDefault: boolean;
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

	const withStats = group.players.filter((p) => p.stats);
	const goals = withStats.reduce((sum, p) => sum + (p.stats?.goals ?? 0), 0);
	const summary = [
		t("squad.count", { n: group.players.length }),
		withStats.length ? t("squad.goalsTotal", { n: goals }) : null,
	]
		.filter((x): x is string => x !== null)
		.join(" · ");
	const rowKeys = isKeeper ? ROW_KEYS_KEEPER : ROW_KEYS_FIELD;
	const rowDefs = rowKeys.map((k) => defs.find((d) => d.msg === k) as StatDef);
	const detailDefs = defs.filter((d) => !rowKeys.includes(d.msg));

	return (
		<div>
			<section
				aria-labelledby={headingId}
				className="hidden space-y-2 lg:block"
			>
				<h3 id={headingId} className="squad-head" style={headStyle}>
					<span className="display t-h4">{groupName}</span>
					<span className="squad-head-count num">
						{t("squad.count", { n: group.players.length })}
					</span>
				</h3>
				<DataTable
					caption={t("squad.caption", { group: groupName, team: team.name })}
					columns={columns}
					rows={group.players}
					rowKey={(p) => p.id}
					rowPaint={() => bar}
				/>
			</section>
			<details
				className="sq-group lg:hidden"
				style={headStyle}
				open={openByDefault || undefined}
			>
				<summary className="sq-summary">
					<h3 className="display t-h4 sq-title">{groupName}</h3>
					<span className="sq-meta num">{summary}</span>
					<span aria-hidden="true" className="sq-chev">
						<ChevronDown className="size-5" />
					</span>
				</summary>
				<ul className="sq-rows">
					{group.players.map((p) => (
						<PlayerRow
							key={p.id}
							player={p}
							t={t}
							lang={lang}
							now={now}
							bar={bar}
							colors={colors}
							abbr={abbr}
							rowDefs={rowDefs}
							detailDefs={detailDefs}
							noStat={noStat}
						/>
					))}
				</ul>
			</details>
		</div>
	);
}

function PlayerRow({
	player: p,
	t,
	lang,
	now,
	bar,
	colors,
	abbr,
	rowDefs,
	detailDefs,
	noStat,
}: {
	player: SquadPlayer;
	t: Translate;
	lang: "es" | "en";
	now: Date;
	bar: string;
	colors: ReturnType<typeof getTeamColors>;
	abbr: string;
	rowDefs: StatDef[];
	detailDefs: StatDef[];
	noStat: string;
}): ReactNode {
	const meta = metaOf(p, t, lang, now);
	const style = { "--row-paint": bar } as CSSProperties;
	return (
		<li className="prow-li" style={style}>
			<details className="prow">
				<summary className="prow-sum">
					<span className="prow-shirt num">
						<span aria-hidden="true">{p.shirt ?? "—"}</span>
						<span className="sr-only">
							{p.shirt === null
								? t("squad.noShirt")
								: t("squad.shirt", { n: p.shirt })}
						</span>
					</span>
					<PlayerAvatar colors={colors} label={abbr} size="sm" />
					<span className="prow-main">
						<span className="prow-name">{p.name}</span>
						{p.stats ? (
							<span className="prow-stats">
								{rowDefs.map((d) => (
									<span key={d.msg} className="prow-stat">
										<span aria-hidden="true" className="prow-lbl">
											{t(`squad.cols.${d.msg}`)}
										</span>
										<span className="sr-only">
											{t(`squad.cols.${d.msg}Long`)}
										</span>{" "}
										<span className="num prow-val">
											{statValue(p.stats, d.key)}
										</span>
									</span>
								))}
							</span>
						) : (
							<span className="prow-stats prow-nostat">{noStat}</span>
						)}
					</span>
					<span aria-hidden="true" className="sq-chev">
						<ChevronDown className="size-5" />
					</span>
				</summary>
				<div className="prow-detail">
					{meta.length ? (
						<p className="pcard-meta">{meta.join(" · ")}</p>
					) : null}
					{p.stats ? (
						<dl className="prow-grid">
							{detailDefs.map((d) => (
								<div key={d.msg}>
									<dt>
										<span aria-hidden="true">{t(`squad.cols.${d.msg}`)}</span>
										<span className="sr-only">
											{t(`squad.cols.${d.msg}Long`)}
										</span>
									</dt>
									<dd className="num">{statValue(p.stats, d.key)}</dd>
								</div>
							))}
						</dl>
					) : null}
					{!meta.length && !p.stats ? (
						<p className="pcard-meta">{noStat}</p>
					) : null}
				</div>
			</details>
		</li>
	);
}
