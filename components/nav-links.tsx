"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n";
import { isActivePath, NAV_ITEMS } from "@/lib/ui/nav-items";
import { cn } from "@/lib/utils";

/**
 * Menu superior, solo desde 1024px (`hidden lg:flex`: con display:none los
 * lectores de pantalla no lo ven en movil). Por debajo de 1024px la navegacion
 * es la barra inferior (`BottomNav`), sin duplicar enlaces en el DOM.
 */
export function NavLinks() {
	const t = useTranslations("Nav");
	const pathname = usePathname();

	return (
		<nav aria-label={t("label")} className="hidden lg:flex">
			<ul className="flex gap-1">
				{NAV_ITEMS.map((item) => {
					const active = isActivePath(pathname, item.href);
					return (
						<li key={item.href}>
							<Link
								href={item.href}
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
