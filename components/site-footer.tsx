import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n";

export const REPO_URL = "https://github.com/nahueroldan/futbolytics";

export function SiteFooter() {
	const t = useTranslations("Footer");
	return (
		<footer className="mt-16 border-t border-line">
			<div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted">
				<p>{t("attribution")}</p>
				<p>{t("disclaimer")}</p>
				<p>
					<Link href="/metodologia" className="font-medium text-ink underline">
						{t("methodology")}
					</Link>{" "}
					<a href={REPO_URL} className="ml-4 font-medium text-ink underline">
						{t("repo")}
					</a>
				</p>
			</div>
		</footer>
	);
}
