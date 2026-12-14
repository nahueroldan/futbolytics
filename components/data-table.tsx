import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FavoriteRow } from "./favorite-mark";
import { ScrollFrame } from "./scroll-frame";

export interface Column<T> {
	key: string;
	/** Encabezado visible (abreviado). */
	header: ReactNode;
	/** Nombre completo para lectores de pantalla. */
	title?: string;
	align?: "left" | "right" | "center";
	/** Offset izquierdo CSS para fijar la columna al hacer scroll horizontal. */
	sticky?: string;
	/** Ultima columna fija: dibuja el borde de separacion. */
	stickyLast?: boolean;
	/** El contenido va en el casillero de posicion (relleno si la fila tiene tono). */
	chip?: boolean;
	/** La celda es el encabezado de fila (`th scope="row"`). */
	rowHeader?: boolean;
	className?: string;
	/** Columna ordenable: estado de orden para `aria-sort`. */
	sort?: "ascending" | "descending" | "none";
	cell: (row: T, index: number) => ReactNode;
}

export type RowTone = "playoff" | "relegation" | null;

const ALIGN = {
	left: "text-left",
	right: "text-right num",
	center: "text-center",
} as const;

/**
 * Tabla declarativa y accesible. Pensada mobile-first: scroll horizontal con
 * columnas fijas, encabezados `scope`, y marcadores de zona con etiqueta
 * (nunca solo color).
 */
export function DataTable<T>({
	caption,
	columns,
	rows,
	rowKey,
	rowTone,
	toneLabel,
	separatorAfter,
	separatorClass,
	rowTeam,
	rowPaint,
	footer,
}: {
	caption: string;
	columns: Column<T>[];
	rows: T[];
	rowKey: (row: T) => string;
	rowTone?: (row: T, index: number) => RowTone;
	/** Texto para lectores de pantalla de cada tono (recibe tambien la fila). */
	toneLabel?: (tone: Exclude<RowTone, null>, row: T) => string;
	/** Fila separadora con etiqueta visible despues de la fila indicada. */
	separatorAfter?: (row: T, index: number) => string | null;
	/** Clase extra de esa fila separadora (p. ej. `cut-relegation` para el descenso). */
	separatorClass?: (row: T, index: number) => string | undefined;
	/** Slug del equipo de la fila: si es el favorito, la fila se destaca. */
	rowTeam?: (row: T) => string | null;
	/** Barra lateral de 4px con el color del club (`background` CSS plano). */
	rowPaint?: (row: T) => string | null;
	/** Placa inferior (leyenda) dentro del marco. */
	footer?: ReactNode;
}) {
	return (
		<ScrollFrame label={caption} footer={footer}>
			<table className="data-table">
				<caption>{caption}</caption>
				<thead>
					<tr>
						{columns.map((c) => (
							<th
								key={c.key}
								scope="col"
								aria-sort={c.sort}
								title={c.title}
								style={c.sticky ? { left: c.sticky } : undefined}
								className={cn(
									ALIGN[c.align ?? "left"],
									c.sticky && "is-sticky z-10",
									c.stickyLast && "is-sticky-last",
									c.className,
								)}
							>
								{c.title ? (
									<span aria-hidden="true">{c.header}</span>
								) : (
									c.header
								)}
								{c.title ? <span className="sr-only">{c.title}</span> : null}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row, i) => {
						const tone = rowTone?.(row, i) ?? null;
						const sep = separatorAfter?.(row, i) ?? null;
						const sepClass = sep ? separatorClass?.(row, i) : undefined;
						const teamSlug = rowTeam?.(row) ?? null;
						const paint = rowPaint?.(row) ?? null;
						const rowStyle: CSSProperties | undefined = paint
							? ({ "--row-paint": paint } as CSSProperties)
							: undefined;
						return (
							<RowGroup
								key={rowKey(row)}
								sep={sep}
								sepClass={sepClass}
								span={columns.length}
							>
								<FavoriteRow
									slug={teamSlug}
									className={tone ? `tone-${tone}` : undefined}
									style={rowStyle}
								>
									{columns.map((c, ci) => {
										const Cell = c.rowHeader ? "th" : "td";
										return (
											<Cell
												key={c.key}
												scope={c.rowHeader ? "row" : undefined}
												style={c.sticky ? { left: c.sticky } : undefined}
												className={cn(
													ALIGN[c.align ?? "left"],
													"font-normal",
													c.sticky && "is-sticky",
													c.stickyLast && "is-sticky-last",
													c.className,
												)}
											>
												{c.chip ? (
													<span className="pos-chip">{c.cell(row, i)}</span>
												) : (
													c.cell(row, i)
												)}
												{ci === 0 && tone && toneLabel ? (
													<span className="sr-only">
														{" "}
														({toneLabel(tone, row)})
													</span>
												) : null}
											</Cell>
										);
									})}
								</FavoriteRow>
							</RowGroup>
						);
					})}
				</tbody>
			</table>
		</ScrollFrame>
	);
}

function RowGroup({
	children,
	sep,
	sepClass,
	span,
}: {
	children: ReactNode;
	sep: string | null;
	sepClass?: string;
	span: number;
}) {
	return (
		<>
			{children}
			{sep ? (
				<tr className={cn("cutline", sepClass)}>
					<td colSpan={span}>
						<span className="cutline-label">{sep}</span>
					</td>
				</tr>
			) : null}
		</>
	);
}
