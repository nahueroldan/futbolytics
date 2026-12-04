"use client";

import {
	ArrowRight,
	CalendarCheck,
	ChevronLeft,
	ChevronRight,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { compHref } from "@/lib/competitions";
import { argentinaDayKey, resolveToday } from "@/lib/fixture/days";
import {
	formatDayKeyLong,
	formatDayKeyShort,
	formatMonthOfDayKey,
} from "@/lib/format";
import { useRouter } from "@/lib/i18n";
import { IconButton } from "./icon-button";

/**
 * Navegador de dia: anterior / siguiente (saltan a dias con partidos), selector
 * de dia y "Hoy". "Hoy" se resuelve en el cliente porque la pagina es estatica.
 */
export function DayNav({
	compKey,
	days,
	current,
	prev,
	next,
}: {
	compKey: string;
	days: string[];
	current: string;
	prev: string | null;
	next: string | null;
}) {
	const t = useTranslations("Fixture");
	const locale = useLocale();
	const router = useRouter();
	// El selector no navega al cambiar (con teclado cada flecha dispararia un cambio): se confirma con "Ir".
	const [picked, setPicked] = useState(current);
	useEffect(() => setPicked(current), [current]);

	const months: { label: string; days: string[] }[] = [];
	for (const d of days) {
		const label = formatMonthOfDayKey(d, locale);
		const last = months.at(-1);
		if (last?.label === label) last.days.push(d);
		else months.push({ label, days: [d] });
	}

	const goToday = () => {
		const target = resolveToday(days, argentinaDayKey());
		if (target) router.push(compHref(compKey, "fixture", "dia", target));
	};

	return (
		<nav aria-label={t("dayNavLabel")} className="space-y-3">
			<p className="display t-h2 first-letter:uppercase">
				{formatDayKeyLong(current, locale)}
			</p>
			<div className="flex flex-wrap items-center gap-2">
				{prev ? (
					<IconButton
						href={compHref(compKey, "fixture", "dia", prev)}
						rel="prev"
						icon={ChevronLeft}
						label={`${t("prevDay")}: ${formatDayKeyShort(prev, locale)}`}
					/>
				) : (
					<IconButton icon={ChevronLeft} label={t("prevDay")} disabled />
				)}
				<IconButton icon={CalendarCheck} label={t("today")} onClick={goToday} />
				{next ? (
					<IconButton
						href={compHref(compKey, "fixture", "dia", next)}
						rel="next"
						icon={ChevronRight}
						label={`${t("nextDay")}: ${formatDayKeyShort(next, locale)}`}
					/>
				) : (
					<IconButton icon={ChevronRight} label={t("nextDay")} disabled />
				)}
				<form
					className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto"
					onSubmit={(e) => {
						e.preventDefault();
						if (picked !== current)
							router.push(compHref(compKey, "fixture", "dia", picked));
					}}
				>
					<label className="flex min-w-0 flex-1 items-center">
						<span className="sr-only">{t("pickDay")}</span>
						<select
							value={picked}
							onChange={(e) => setPicked(e.target.value)}
							className="min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-raised px-3 text-sm font-semibold sm:w-auto sm:min-w-56"
						>
							{months.map((m) => (
								<optgroup key={m.label} label={m.label}>
									{m.days.map((d) => (
										<option key={d} value={d}>
											{formatDayKeyShort(d, locale)}
										</option>
									))}
								</optgroup>
							))}
						</select>
					</label>
					<IconButton type="submit" icon={ArrowRight} label={t("goToDay")} />
				</form>
			</div>
		</nav>
	);
}
