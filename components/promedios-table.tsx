import { ArrowDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatPromedio } from "@/lib/analytics/promedios";
import type { PromedioTableRow } from "@/lib/analytics/promedios-table";
import { Link } from "@/lib/i18n";
import { getTeamColors } from "@/lib/teams";
import { barPaint } from "@/lib/ui/pattern-paint";
import { type Column, DataTable } from "./data-table";
import { FavoriteMark } from "./favorite-mark";
import { TeamBadge } from "./team-badge";

/** Celda "puntos/partidos" de una temporada; sin partidos, raya. */
function cellText(points: number, played: number): string {
	return played === 0 ? "-" : `${points}/${played}`;
}

/**
 * Tabla de promedios sobre `DataTable` (mismo lenguaje, cebra y tema del
 * favorito que las demas). La zona de descenso va con casillero rojo, flecha,
 * etiqueta en la linea de corte y texto para lectores: nunca solo color.
 * Desde 640px hay una columna por temporada; en movil el desglose va bajo el
 * nombre para que entre en 360px sin scroll horizontal.
 */
export function PromediosTable({
	caption,
	rows,
	years,
	separator,
	undecided,
	closed,
	footer,
}: {
	caption: string;
	rows: PromedioTableRow[];
	years: number[];
	separator: "." | ",";
	/** Algun empate cruza el limite de la zona de descenso. */
	undecided: boolean;
	/** La temporada vigente termino: se marca quien descendio y por cual via. */
	closed: boolean;
	footer?: ReactNode;
}) {
	const t = useTranslations("Averages");
	const tTables = useTranslations("Tables");
	const zoneSize = rows.filter((r) => r.inRelegationZone).length;
	/** El descenso por promedio ya esta decidido (temporada cerrada y sin empate en el corte). */
	const decided = closed && rows.some((r) => r.closedRelegation === "promedio");
	const isDown = (r: PromedioTableRow) =>
		r.closedRelegation !== null || r.inRelegationZone;

	const columns: Column<PromedioTableRow>[] = [
		{
			key: "pos",
			header: "#",
			title: tTables("position"),
			align: "right",
			sticky: "0",
			chip: true,
			className:
				"w-10 min-w-10 max-sm:pr-1 max-sm:[&_.pos-chip]:min-w-6 sm:w-12 sm:min-w-12",
			cell: (r) => (
				<>
					{r.position}
					{r.tied ? (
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
			header: tTables("team"),
			sticky: "2.5rem",
			stickyLast: true,
			rowHeader: true,
			className: "min-w-28 max-w-44 sm:min-w-40 sm:max-w-none",
			cell: (r) => (
				<>
					<Link
						href={`/equipos/${r.team.slug}`}
						className="team-link avg-link flex items-center gap-1 font-semibold sm:gap-2 hover:underline"
					>
						<TeamBadge
							slug={r.team.slug}
							name={r.team.name}
							shortCode={r.team.shortCode}
							size="sm"
						/>
						<span className="team-name">{r.team.name}</span>
						<FavoriteMark slug={r.team.slug} />
						{isDown(r) ? (
							<ArrowDown aria-hidden="true" className="size-4 shrink-0" />
						) : null}
						{r.ascendido ? (
							<>
								<span aria-hidden="true" className="avg-tag">
									{t("promotedShort")}
								</span>
								<span className="sr-only">({t("promoted")})</span>
							</>
						) : null}
					</Link>
					{r.closedRelegation ? (
						// Texto visible (nunca solo color); los lectores lo oyen en `toneLabel`.
						<div aria-hidden="true" className="avg-status">
							{r.closedRelegation === "annual"
								? t("relegatedAnnual")
								: t("relegatedAverage")}
						</div>
					) : null}
					<div className="avg-years sm:hidden">
						{r.seasons.map((c) => (
							<span key={c.seasonYear}>
								{c.seasonYear} {cellText(c.points, c.played)}
							</span>
						))}
					</div>
				</>
			),
		},
		...years.map(
			(year, i): Column<PromedioTableRow> => ({
				key: `y${year}`,
				header: String(year),
				title: t("seasonLong", { year }),
				align: "right",
				className: "max-sm:hidden",
				cell: (r) => cellText(r.seasons[i].points, r.seasons[i].played),
			}),
		),
		{
			key: "pts",
			header: tTables("pts"),
			title: t("totalPointsLong"),
			align: "right",
			className: "max-sm:px-1",
			cell: (r) => r.points,
		},
		{
			key: "pj",
			header: tTables("played"),
			title: t("totalPlayedLong"),
			align: "right",
			className: "max-sm:px-1",
			cell: (r) => r.played,
		},
		{
			key: "prom",
			header: t("avg"),
			title: t("avgLong"),
			align: "right",
			className: "font-bold max-sm:px-1",
			cell: (r) => formatPromedio(r, { separator }),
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
			rowTone={(r) => (isDown(r) ? "relegation" : null)}
			toneLabel={(_tone, r) =>
				r.closedRelegation === "annual"
					? t("relegatedAnnual")
					: r.closedRelegation === "promedio"
						? t("relegatedAverage")
						: t("relegationRow")
			}
			separatorAfter={(_r, i) =>
				zoneSize > 0 && i === rows.length - zoneSize - 1
					? decided
						? t("cutlineClosed", { n: zoneSize })
						: undecided
							? t("cutlineUndecided", { n: zoneSize })
							: t("cutline", { n: zoneSize })
					: null
			}
			separatorClass={() => "cut-relegation"}
		/>
	);
}
