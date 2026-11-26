import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n";
import { IconButton } from "./icon-button";
import { NavLinks } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
	const t = useTranslations("Nav");
	const locale = useLocale();
	const other = locale === "es" ? "en" : "es";
	return (
		<header className="brand-bar relative z-30">
			<div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
				<Link
					href="/"
					className="brand-link on-dark no-underline"
					aria-label={t("homeLink")}
				>
					<Image
						src="/logos/futbolytics-logo.webp"
						alt=""
						width={165}
						height={28}
						priority
						unoptimized
						className="h-7 w-auto"
					/>
				</Link>
				<div className="flex items-center gap-2">
					<NavLinks />
					<ThemeToggle />
					<IconButton
						variant="dark"
						href="/"
						locale={other}
						hrefLang={other}
						lang={other}
						label={t("switchTo")}
						side="bottom"
						glyph={
							<span className="text-xs font-extrabold uppercase">{other}</span>
						}
					/>
				</div>
			</div>
		</header>
	);
}
