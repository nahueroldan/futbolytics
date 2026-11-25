import { useTranslations } from "next-intl";
import type { Outcome } from "@/lib/analytics/matches";
import { cn } from "@/lib/utils";

const TONE: Record<Outcome, string> = {
	W: "bg-win text-paper",
	D: "bg-draw text-paper",
	L: "bg-loss text-paper",
};

const SIZE = {
	sm: "size-5 text-[0.6875rem]",
	md: "size-7 text-xs",
} as const;

/** Racha de resultados, del mas viejo al mas reciente. Letra + color. */
export function FormStrip({
	results,
	size = "sm",
}: {
	results: Outcome[];
	size?: keyof typeof SIZE;
}) {
	const t = useTranslations("Common");
	if (results.length === 0) {
		return <span className="text-muted">{t("noData")}</span>;
	}
	const spoken = results.map((r) => t(`outcomeLong.${r}`)).join(", ");
	return (
		<span
			role="img"
			aria-label={`${t("form")}: ${spoken}`}
			className="inline-flex gap-0.5"
		>
			{results.map((r, i) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: lista fija de resultados ordenados
					key={i}
					aria-hidden="true"
					className={cn(
						"inline-flex items-center justify-center rounded-[3px] font-bold",
						SIZE[size],
						TONE[r],
					)}
				>
					{t(`outcome.${r}`)}
				</span>
			))}
		</span>
	);
}
