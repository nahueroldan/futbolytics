"use client";

import { useTranslations } from "next-intl";
import { competitionKey } from "@/lib/competitions";
import { Link, usePathname } from "@/lib/i18n";
import {
	isActivePath,
	NAV_ITEMS,
	navHref,
	visibleNavItems,
} from "@/lib/ui/nav-items";
import { cn } from "@/lib/utils";
import { useCompetition } from "./competition-provider";

/**
 * Menu superior, solo desde 1024px (`hidden lg:flex`: con display:none los
 * lectores de pantalla no lo ven en movil). Por debajo de 1024px la navegacion
 * es la barra inferior (`BottomNav`), sin duplicar enlaces en el DOM.
 */
export function NavLinks() {
	const t = useTranslations("Nav");
	const pathname = usePathname();
	// En rutas de competencia es la de la URL; fuera de ellas, la elegida/guardada.
	const { competition } = useCompetition();
	if (!competition) return null;
	const compKey = competitionKey(competition);

	return (
		<nav aria-label={t("label")} className="hidden lg:flex">
			<ul className="flex gap-1">
				{visibleNavItems(NAV_ITEMS, competition).map((item) => {
					const active = isActivePath(pathname, item.href);
					return (
						<li key={item.href}>
							<Link
								href={navHref(item, compKey)}
								aria-current={active ? "page" : undefined}
								className={cn(
									"on-dark flex min-h-11 items-center rounded-md border-b-2 border-transparent px-3 text-sm no-underline",
									active
										? "border-bar-accent font-bold text-chalk"
										: "font-medium text-chalk/80 hover:text-chalk",
								)}
							>
								{t(item.key)}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
