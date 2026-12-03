"use client";

import {
	Columns2,
	Columns3,
	LayoutGrid,
	LayoutList,
	type LucideIcon,
	RotateCcw,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useId } from "react";
import {
	DEFAULT_HOME_LAYOUT,
	type HomeLayout,
	isDefaultHomeLayout,
	RESULTS_COLUMNS,
	UPCOMING_COLUMNS,
} from "@/lib/ui/home-layout";
import { nextRadioIndex } from "@/lib/ui/settings-menu";
import { IconButton } from "./icon-button";

const COLUMNS_ICON: Record<string, LucideIcon> = {
	auto: LayoutGrid,
	"1": LayoutList,
	"2": Columns2,
	"3": Columns3,
};

type Props = {
	layout: HomeLayout;
	onChange: (next: HomeLayout) => void;
	announce: (message: string) => void;
};

/**
 * Distribucion del inicio (Ajustes > Inicio): un radiogroup de columnas por
 * bloque (flechas, Home y End; tabindex itinerante) y "Restablecer".
 */
export function HomeLayoutPicker({ layout, onChange, announce }: Props) {
	const t = useTranslations("Settings");
	const id = useId();

	const label = (v: number | "auto") =>
		v === "auto" ? t("columnsAuto") : t("columns", { count: v });

	// Funcion (no componente anidado): un componente definido aqui se remontaria
	// en cada render y el foco se perderia al elegir con flechas.
	function group<T extends number | "auto">({
		field,
		title,
		options,
		value,
	}: {
		field: keyof HomeLayout;
		title: string;
		options: readonly T[];
		value: T;
	}) {
		const labelId = `${id}-${field}`;
		const pick = (next: T) => {
			if (next === value) return;
			onChange({ ...layout, [field]: next });
			announce(
				t("homeChanged", { block: title, value: label(next).toLowerCase() }),
			);
		};
		const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
			const radios = Array.from(
				e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'),
			);
			const idx = nextRadioIndex(options.length, options.indexOf(value), e.key);
			if (idx < 0) return;
			e.preventDefault();
			pick(options[idx]);
			radios[idx]?.focus();
		};
		return (
			<div key={field}>
				<p id={labelId} className="mb-1.5 text-sm font-semibold">
					{title}
				</p>
				{/* biome-ignore lint/a11y/useSemanticElements: radiogroup de botones de icono (patron WAI-ARIA), sin <fieldset> */}
				<div
					role="radiogroup"
					aria-labelledby={labelId}
					className="flex flex-wrap gap-2"
					onKeyDown={onKeyDown}
				>
					{options.map((o) => (
						<IconButton
							key={String(o)}
							icon={COLUMNS_ICON[String(o)]}
							label={label(o)}
							checked={o === value}
							tabIndex={o === value ? 0 : -1}
							side="top"
							onClick={() => pick(o)}
						/>
					))}
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-3">
			{group({
				field: "results",
				title: t("homeResults"),
				options: RESULTS_COLUMNS,
				value: layout.results,
			})}
			{group({
				field: "upcoming",
				title: t("homeUpcoming"),
				options: UPCOMING_COLUMNS,
				value: layout.upcoming,
			})}
			<p className="text-sm text-muted">{t("homeHint")}</p>
			<IconButton
				icon={RotateCcw}
				label={t("homeReset")}
				side="top"
				disabled={isDefaultHomeLayout(layout)}
				onClick={() => {
					onChange(DEFAULT_HOME_LAYOUT);
					announce(t("homeResetDone"));
				}}
			/>
		</div>
	);
}
