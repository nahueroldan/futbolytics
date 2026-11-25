"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { argentinaDayKey, resolveToday } from "@/lib/fixture/days";
import {
	formatDayKeyLong,
	formatDayKeyShort,
	formatMonthOfDayKey,
} from "@/lib/format";
import { Link, useRouter } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const BTN =
	"inline-flex min-h-11 min-w-11 items-center justify-center gap-1 border border-line bg-surface px-3 text-sm font-semibold no-underline";

/**
 * Navegador de dia: anterior / siguiente (saltan a dias con partidos), selector
 * de dia y "Hoy". "Hoy" se resuelve en el cliente porque la pagina es estatica.
 */
export function DayNav({
	days,
	current,
	prev,
	next,
}: {
	days: string[];
	current: string;
	prev: string | null;
	next: string | null;
}) {
	const t = useTranslations("Fixture");
	const locale = useLocale();
	const router = useRouter();

	const months: { label: string; days: string[] }[] = [];
	for (const d of days) {
		const label = formatMonthOfDayKey(d, locale);
		const last = months.at(-1);
		if (last?.label === label) last.days.push(d);
		else months.push({ label, days: [d] });
	}

	const goToday = () => {
		const target = resolveToday(days, argentinaDayKey());
		if (target) router.push(`/fixture/dia/${target}`);
	};

	return (
		<nav aria-label={t("dayNavLabel")} className="space-y-3">
			<p className="display text-3xl first-letter:uppercase sm:text-4xl">
				{formatDayKeyLong(current, locale)}
			</p>
			<div className="flex flex-wrap items-center gap-2">
				{prev ? (
					<Link
						href={`/fixture/dia/${prev}`}
						className={BTN}
						rel="prev"
						title={formatDayKeyShort(prev, locale)}
					>
						<ChevronLeft aria-hidden="true" className="size-5" />
						<span className="sr-only sm:not-sr-only">{t("prevDay")}</span>
					</Link>
				) : (
					<button
						type="button"
						disabled
						className={cn(BTN, "cursor-not-allowed opacity-50")}
					>
						<ChevronLeft aria-hidden="true" className="size-5" />
						<span className="sr-only sm:not-sr-only">{t("prevDay")}</span>
					</button>
				)}
				<button type="button" className={BTN} onClick={goToday}>
					{t("today")}
				</button>
				{next ? (
					<Link
						href={`/fixture/dia/${next}`}
						className={BTN}
						rel="next"
						title={formatDayKeyShort(next, locale)}
					>
						<span className="sr-only sm:not-sr-only">{t("nextDay")}</span>
						<ChevronRight aria-hidden="true" className="size-5" />
					</Link>
				) : (
					<button
						type="button"
						disabled
						className={cn(BTN, "cursor-not-allowed opacity-50")}
					>
						<span className="sr-only sm:not-sr-only">{t("nextDay")}</span>
						<ChevronRight aria-hidden="true" className="size-5" />
					</button>
				)}
				<label className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto">
					<span className="sr-only">{t("pickDay")}</span>
					<select
						value={current}
						onChange={(e) => router.push(`/fixture/dia/${e.target.value}`)}
						className="min-h-11 w-full min-w-0 border border-line bg-surface px-2 text-sm font-semibold sm:w-auto sm:min-w-56"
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
			</div>
		</nav>
	);
}
