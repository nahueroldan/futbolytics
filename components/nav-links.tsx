"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ITEMS = [
	{ href: "/", key: "home" },
	{ href: "/tablas", key: "tables" },
	{ href: "/fixture", key: "fixture" },
	{ href: "/equipos", key: "teams" },
	{ href: "/promedios", key: "averages" },
	{ href: "/simulador", key: "simulator" },
	{ href: "/metodologia", key: "methodology" },
] as const;

export function NavLinks() {
	const t = useTranslations("Nav");
	const pathname = usePathname();
	const [open, setOpen] = useState(false);

	// biome-ignore lint/correctness/useExhaustiveDependencies: cerrar el menu al navegar
	useEffect(() => {
		setOpen(false);
	}, [pathname]);

	const isActive = (href: string) =>
		href === "/" ? pathname === "/" : pathname.startsWith(href);

	return (
		<>
			<button
				type="button"
				className="inline-flex size-11 items-center justify-center border border-line bg-surface lg:hidden"
				aria-expanded={open}
				aria-controls="menu-principal"
				aria-label={open ? t("close") : t("menu")}
				onClick={() => setOpen((v) => !v)}
			>
				{open ? (
					<X aria-hidden className="size-5" />
				) : (
					<Menu aria-hidden className="size-5" />
				)}
			</button>
			<nav
				id="menu-principal"
				aria-label={t("label")}
				className={cn(
					"absolute inset-x-0 top-full border-b border-line bg-paper px-4 pb-4 lg:static lg:flex lg:border-0 lg:bg-transparent lg:p-0",
					open ? "block" : "hidden lg:flex",
				)}
			>
				<ul className="flex flex-col lg:flex-row lg:gap-1">
					{ITEMS.map((item) => (
						<li key={item.href}>
							<Link
								href={item.href}
								aria-current={isActive(item.href) ? "page" : undefined}
								className={cn(
									"flex min-h-11 items-center border-b border-line px-1 text-base font-medium lg:border-b-2 lg:border-transparent lg:px-3 lg:text-sm",
									isActive(item.href)
										? "font-bold text-ink lg:border-accent"
										: "text-muted hover:text-ink",
								)}
							>
								{t(item.key)}
							</Link>
						</li>
					))}
				</ul>
			</nav>
		</>
	);
}
