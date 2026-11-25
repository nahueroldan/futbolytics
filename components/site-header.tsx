import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n";
import { NavLinks } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
	const t = useTranslations("Nav");
	const locale = useLocale();
	const other = locale === "es" ? "en" : "es";
	return (
		<header className="relative z-30 border-b border-line bg-paper">
			<div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
				<Link href="/" className="display text-2xl leading-none no-underline">
					Futbolytics
					<span className="ml-2 text-sm font-semibold text-muted [font-stretch:100%]">
						Argentina
					</span>
				</Link>
				<div className="flex items-center gap-3">
					<NavLinks />
					<ThemeToggle />
					<Link
						href="/"
						locale={other}
						hrefLang={other}
						lang={other}
						aria-label={t("switchTo")}
						className="inline-flex size-11 items-center justify-center border border-line bg-surface text-sm font-bold uppercase"
					>
						{other}
					</Link>
				</div>
			</div>
		</header>
	);
}
