import type { CSSProperties, ReactNode } from "react";

/**
 * Lista semantica de resultados en grilla: una columna en movil y `columns`
 * (1, 2 o 3) desde 640 px. Sin `columns` usa la variable CSS `--cols` del
 * contenedor (1 por defecto), que luego puede fijar la preferencia del usuario.
 * La grilla y sus estilos viven en `.results-grid` (globals.css).
 */
export function ResultsGrid({
	columns,
	children,
}: {
	columns?: 1 | 2 | 3;
	children: ReactNode;
}) {
	return (
		<ul
			className="results-grid"
			style={columns ? ({ "--cols": columns } as CSSProperties) : undefined}
		>
			{children}
		</ul>
	);
}
