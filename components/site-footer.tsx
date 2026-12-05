import { getLocale, getTranslations } from "next-intl/server";
import { getLastSuccessfulSync } from "@/lib/data";
import { formatStamp } from "@/lib/format";

/**
 * Pie del sitio: solo la hora de los datos y el copyright del dueño.
 * La hora sale del ultimo sync exitoso; sin sync registrado no se muestra.
 */
export async function SiteFooter() {
	const [t, locale, syncedAt] = await Promise.all([
		getTranslations("Footer"),
		getLocale(),
		getLastSuccessfulSync(),
	]);
	const year = new Date().getFullYear();
	return (
		<footer className="mt-16 border-t-4 border-bar-accent bg-pitch-deep text-chalk">
			<div className="mx-auto flex max-w-6xl flex-col gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(env(safe-area-inset-bottom)+7rem)] lg:pb-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] pt-8 text-sm text-chalk/80">
				{syncedAt ? (
					<p className="text-pretty leading-relaxed">
						{t("dataAsOf")}{" "}
						<span className="whitespace-nowrap">
							<time dateTime={syncedAt} className="num font-medium text-chalk">
								{formatStamp(syncedAt, locale)}
							</time>{" "}
							{t("tzNote")}
						</span>
					</p>
				) : null}
				<p>
					© {year} Futbolytics ·{" "}
					<a
						href="https://nahuroldan.dev"
						rel="noopener"
						className="site-footer-link font-medium text-chalk underline"
					>
						nahuroldan.dev
					</a>
				</p>
			</div>
		</footer>
	);
}
