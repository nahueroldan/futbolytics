import { useLocale, useTranslations } from "next-intl";
import { formatStamp } from "@/lib/format";

/** "Datos al ..." desde el ultimo sync exitoso. */
export function FreshnessBadge({ syncedAt }: { syncedAt: string | null }) {
	const t = useTranslations("Common");
	const locale = useLocale();
	return (
		<p className="inline-flex items-center gap-2 text-sm text-muted">
			<span
				aria-hidden="true"
				className={`size-2 rounded-full ${syncedAt ? "bg-win" : "bg-draw"}`}
			/>
			{syncedAt ? (
				<span>
					{t("dataAsOf")}{" "}
					<time dateTime={syncedAt} className="num font-medium text-ink">
						{formatStamp(syncedAt, locale)}
					</time>{" "}
					{t("tzNote")}
				</span>
			) : (
				<span>{t("noSync")}</span>
			)}
		</p>
	);
}
