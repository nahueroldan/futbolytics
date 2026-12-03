import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n";
import { CompetitionBadge } from "./competition-badge";
import { NavLinks } from "./nav-links";

export function SiteHeader() {
	const t = useTranslations("Nav");
	return (
		<header className="brand-bar relative z-30">
			<div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
				<div className="flex min-w-0 items-center gap-3">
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
					<CompetitionBadge />
				</div>
				<NavLinks />
			</div>
		</header>
	);
}
