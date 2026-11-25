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
		<div className={cn("border-l-2 border-line py-1 pl-4", className)}>
			<p className="text-sm text-muted">{label}</p>
			<p className="display num mt-1 text-5xl text-ink">{value}</p>
			{hint ? <p className="mt-1 text-sm text-ink">{hint}</p> : null}
			{children}
		</div>
	);
}
