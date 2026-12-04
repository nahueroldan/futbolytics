import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Cabecera con titulo grande; hoy la usan las fichas de equipo, H2H y las secciones en construccion.
 * `compact` (solo la ficha de equipo): desde 1024px queda en una franja baja con el titulo y las
 * `actions` (favorito) juntos a la izquierda y las metricas (`children`) en una fila a la derecha;
 * por debajo de 1024px se apila igual que la cabecera comun.
 */
export function PageHeader({
	title,
	lead,
	actions,
	children,
	compact = false,
}: {
	title: ReactNode;
	lead?: ReactNode;
	actions?: ReactNode;
	children?: ReactNode;
	compact?: boolean;
}) {
	return (
		<header className={cn("page-hero mb-8", compact && "page-hero-compact")}>
			<div className={cn(compact && "phc-main")}>
				<h1 className="display t-page">{title}</h1>
				{actions ? <div className="phc-actions mt-4">{actions}</div> : null}
			</div>
			{lead ? (
				<div className="mt-3 max-w-[60ch] text-base text-muted sm:text-lg">
					{lead}
				</div>
			) : null}
			{children}
		</header>
	);
}
