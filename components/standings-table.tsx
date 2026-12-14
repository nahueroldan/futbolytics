import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { StandingRow } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getTeamColors } from "@/lib/teams";
import { barPaint } from "@/lib/ui/pattern-paint";
import { type Column, DataTable } from "./data-table";
import { FavoriteMark } from "./favorite-mark";
import { FormStrip } from "./form-strip";
import { TeamBadge } from "./team-badge";

/**
 * Tabla de posiciones sobre `DataTable`. `qualifiers` marca (con etiqueta) a
 * los equipos que clasifican a playoffs; null = sin marcador. No hay zona de
 * descenso: el reglamento aun no esta confirmado.
 */
export function StandingsTable({
	caption,
	rows,
	qualifiers,
	variant = "full",
	footer,
	qualifiesTo = "playoffs",
}: {
	caption: string;
	rows: StandingRow[];
	qualifiers: number | null;
	variant?: "full" | "compact";
	/** Placa inferior dentro del marco (leyenda). */
	footer?: ReactNode;
	/** A donde clasifican los marcados: playoffs (liga) u octavos de final (copa). */
	qualifiesTo?: "playoffs" | "octavos";
}) {
	const t = useTranslations("Tables");
	const compact = variant === "compact";

	const columns: Column<StandingRow>[] = [
		{
			key: "pos",
			header: "#",
			title: t("position"),
			align: "right",
			sticky: "0",
			chip: true,
			className: "w-12 min-w-12",
			cell: (r) => (
				<>
					{r.position}
					{r.tieUnresolved ? (
						<>
							<span aria-hidden="true">=</span>
							<span className="sr-only"> ({t("tie")})</span>
						</>
					) : null}
				</>
			),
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
					className="team-link flex items-center gap-2 font-semibold hover:underline"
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
			key: "pts",
			header: t("pts"),
			title: t("ptsLong"),
			align: "right",
			className: "font-bold",
			cell: (r) => r.points,
		},
		{
			key: "pj",
			header: t("played"),
			title: t("playedLong"),
			align: "right",
			cell: (r) => r.played,
		},
		...(compact
			? []
			: ([
					{
						key: "w",
						header: t("won"),
						title: t("wonLong"),
						align: "right",
						cell: (r) => r.won,
					},
					{
						key: "d",
						header: t("drawn"),
						title: t("drawnLong"),
						align: "right",
						cell: (r) => r.drawn,
					},
					{
						key: "l",
						header: t("lost"),
						title: t("lostLong"),
						align: "right",
						cell: (r) => r.lost,
					},
					{
						key: "gf",
						header: t("gf"),
						title: t("gfLong"),
						align: "right",
						cell: (r) => r.goalsFor,
					},
					{
						key: "ga",
						header: t("ga"),
						title: t("gaLong"),
						align: "right",
						cell: (r) => r.goalsAgainst,
					},
				] satisfies Column<StandingRow>[])),
		{
			key: "gd",
			header: t("gd"),
			title: t("gdLong"),
			align: "right",
			cell: (r) =>
				r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference,
		},
		{
			key: "form",
			header: t("form"),
			title: t("formLong"),
			align: "left",
			cell: (r) => <FormStrip results={r.form} />,
		},
	];

	return (
		<DataTable
			caption={caption}
			columns={columns}
			rows={rows}
			rowKey={(r) => r.team.id}
			rowTeam={(r) => r.team.slug}
			rowPaint={(r) => barPaint(getTeamColors(r.team.slug).colors)}
			footer={footer}
			rowTone={(r) =>
				qualifiers !== null && r.position <= qualifiers ? "playoff" : null
			}
			toneLabel={() =>
				t(qualifiesTo === "octavos" ? "qualifiesCup" : "qualifies")
			}
			separatorAfter={(_r, i) =>
				qualifiers !== null && i === qualifiers - 1 && i < rows.length - 1
					? t(qualifiesTo === "octavos" ? "cutlineCup" : "cutline", {
							n: qualifiers,
						})
					: null
			}
		/>
	);
}
