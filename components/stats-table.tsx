"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import {
	METRIC_BETTER,
	rankTeams,
	type StatMetric,
	type TeamStatRow,
} from "@/lib/analytics/team-stats";
import type { TeamRef } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getTeamColors } from "@/lib/teams";
import { barPaint } from "@/lib/ui/pattern-paint";
import { type Column, DataTable } from "./data-table";
import { FavoriteMark } from "./favorite-mark";
import { TeamBadge } from "./team-badge";

export interface StatsTableRow {
	team: TeamRef;
	stats: TeamStatRow;
}

const TOP = 5;

/** Metricas ordenables, en el orden de las columnas. */
const SORTABLE: { metric: StatMetric; key: string }[] = [
	{ metric: "gfPerGame", key: "gfpg" },
	{ metric: "gaPerGame", key: "gapg" },
	{ metric: "cleanSheets", key: "cs" },
	{ metric: "winless", key: "wl" },
	{ metric: "homePpg", key: "homePpg" },
	{ metric: "awayPpg", key: "awayPpg" },
	{ metric: "goalDifference", key: "gd" },
];

/**
 * Rankings de equipos sobre `DataTable`: encabezados que son botones
 * (`aria-sort`), puesto segun el ranking elegido y top 5 marcado con barra y
 * texto para lectores.
 */
export function StatsTable({
	caption,
	rows,
	footer,
}: {
	caption: string;
	rows: StatsTableRow[];
	/** Placa inferior dentro del marco (leyenda). */
	footer?: ReactNode;
}) {
	const t = useTranslations("Stats");
	const locale = useLocale();
	const [metric, setMetric] = useState<StatMetric>("gfPerGame");
	const [reversed, setReversed] = useState(false);

	const byId = new Map(rows.map((r) => [r.stats.teamId, r]));
	const ranked = rankTeams(
		rows.map((r) => r.stats),
		metric,
	);
	const withValue = ranked.filter((r) => r.rank !== null);
	const noValue = ranked.filter((r) => r.rank === null);
	const ordered = [...(reversed ? withValue.reverse() : withValue), ...noValue];

	const num2 = new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-AR", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
	const fmt = (v: number | null) =>
		v === null ? (
			<>
				<span aria-hidden="true">–</span>
				<span className="sr-only">{t("noValue")}</span>
			</>
		) : (
			num2.format(v)
		);

	const labelOf = (key: string) => t(`${key}Long`);
	const activeKey = SORTABLE.find((s) => s.metric === metric)?.key ?? "gfpg";
	const better = METRIC_BETTER[metric];

	const press = (next: StatMetric) => {
		if (next === metric) setReversed((v) => !v);
		else {
			setMetric(next);
			setReversed(false);
		}
	};
	const sortState = (m: StatMetric): "ascending" | "descending" | "none" => {
		if (m !== metric) return "none";
		const bestFirstAsc = METRIC_BETTER[m] === "low";
		return bestFirstAsc !== reversed ? "ascending" : "descending";
	};

	const cellOf = (m: StatMetric, r: TeamStatRow): ReactNode => {
		switch (m) {
			case "gfPerGame":
				return fmt(r.gfPerGame);
			case "gaPerGame":
				return fmt(r.gaPerGame);
			case "homePpg":
				return fmt(r.homePpg);
			case "awayPpg":
				return fmt(r.awayPpg);
			case "goalDifference":
				return r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference;
			default:
				return r[m];
		}
	};

	const columns: Column<StatsTableRow & { rank: number | null }>[] = [
		{
			key: "rank",
			header: "#",
			title: t("rank"),
			align: "right",
			sticky: "0",
			chip: true,
			className: "w-12 min-w-12",
			cell: (r) => r.rank ?? "–",
		},
		{
			key: "team",
			header: t("team"),
			sticky: "3rem",
			stickyLast: true,
			rowHeader: true,
			className: "min-w-40 max-w-44 sm:max-w-none",
			cell: (r) => (
				<Link
					href={`/equipos/${r.team.slug}`}
					className="flex min-h-11 items-center gap-2 font-semibold hover:underline"
				>
					<TeamBadge
						slug={r.team.slug}
						name={r.team.name}
						shortCode={r.team.shortCode}
						size="sm"
					/>
					<span className="team-name">{r.team.name}</span>
					<FavoriteMark slug={r.team.slug} />
				</Link>
			),
		},
		{
			key: "pj",
			header: t("played"),
			title: t("playedLong"),
			align: "right",
			cell: (r) => r.stats.played,
		},
		...SORTABLE.map(
			({
				metric: m,
				key,
			}): Column<StatsTableRow & { rank: number | null }> => ({
				key,
				align: "right",
				sort: sortState(m),
				header: (
					<button
						type="button"
						className="sort-btn"
						data-active={m === metric}
						onClick={() => press(m)}
					>
						<span aria-hidden="true">{t(key)}</span>
						<span className="sr-only">
							{t("sortBy", { metric: labelOf(key) })}
						</span>
						{m === metric ? (
							sortState(m) === "ascending" ? (
								<ArrowUp aria-hidden="true" className="size-3.5" />
							) : (
								<ArrowDown aria-hidden="true" className="size-3.5" />
							)
						) : null}
					</button>
				),
				className: m === metric ? "font-bold" : undefined,
				cell: (r) => cellOf(m, r.stats),
			}),
		),
	];

	const data = ordered.map((o) => {
		const row = byId.get(o.row.teamId) as StatsTableRow;
		return { ...row, rank: o.rank };
	});

	return (
		<div className="space-y-2">
			<p role="status" className="text-sm text-muted">
				{t("sortedBy", {
					metric: labelOf(activeKey),
					order: t(
						(better === "high") !== reversed ? "orderBest" : "orderWorst",
					),
				})}
			</p>
			<DataTable
				caption={caption}
				columns={columns}
				rows={data}
				rowKey={(r) => r.team.id}
				rowTeam={(r) => r.team.slug}
				footer={footer}
				rowPaint={(r) => barPaint(getTeamColors(r.team.slug).colors)}
				rowTone={(r) => (r.rank !== null && r.rank <= TOP ? "top" : null)}
				toneLabel={() => t("top")}
			/>
		</div>
	);
}
