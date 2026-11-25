"use client";

import { useTranslations } from "next-intl";
import { STATUS_FILTERS, type StatusFilter } from "@/lib/fixture/status-filter";

/**
 * Filtro de estado reutilizable: Todos / Proximos / Finalizados con contador.
 * Controlado: el padre guarda el valor y filtra en el cliente.
 */
export function StatusFilterBar({
	value,
	onChange,
	counts,
}: {
	value: StatusFilter;
	onChange: (next: StatusFilter) => void;
	counts: Record<StatusFilter, number>;
}) {
	const t = useTranslations("Fixture");
	return (
		<fieldset className="flex flex-wrap gap-1.5" aria-label={t("filterLabel")}>
			{STATUS_FILTERS.map((f) => (
				<button
					key={f}
					type="button"
					className="filter-btn"
					aria-pressed={value === f}
					onClick={() => onChange(f)}
				>
					{t(`filter.${f}`)}
					<span className="num ml-1.5 opacity-80">{counts[f]}</span>
				</button>
			))}
		</fieldset>
	);
}
