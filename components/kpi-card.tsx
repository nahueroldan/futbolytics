import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Numero primero: valor grande, etiqueta y contexto debajo. */
export function KpiCard({
	label,
	value,
	hint,
	children,
	className,
}: {
	label: string;
	value: ReactNode;
	hint?: ReactNode;
	children?: ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("card lift p-4 sm:p-5", className)}>
			<p className="eyebrow text-muted">{label}</p>
			<p className="display num t-kpi mt-1 text-ink">{value}</p>
			{hint ? <p className="mt-1 text-sm text-ink">{hint}</p> : null}
			{children}
		</div>
	);
}
