"use client";

import { CircleCheck, Clock, List } from "lucide-react";
import { useTranslations } from "next-intl";
import { STATUS_FILTERS, type StatusFilter } from "@/lib/fixture/status-filter";
import { IconButton } from "./icon-button";

const ICON = { all: List, upcoming: Clock, finished: CircleCheck } as const;

/**
 * Filtro de estado: Todos (lista), Proximos (reloj) y Finalizados (check), con
 * contador y tooltip. Controlado: el padre guarda el valor y filtra en el cliente.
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
		<fieldset className="flex flex-wrap gap-2" aria-label={t("filterLabel")}>
			{STATUS_FILTERS.map((f) => (
				<IconButton
					key={f}
					icon={ICON[f]}
					label={t(`filter.${f}`)}
					count={counts[f]}
					side="bottom"
					pressed={value === f}
					onClick={() => onChange(f)}
				/>
			))}
		</fieldset>
	);
}
