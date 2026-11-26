"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { FEATURES } from "@/lib/features";
import { Link, usePathname } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { IconButton } from "./icon-button";

const ITEMS = [
	{ href: "/", key: "home" },
	{ href: "/tablas", key: "tables" },
	{ href: "/fixture", key: "fixture" },
	{ href: "/llaves", key: "bracket" },
	{ href: "/estadisticas", key: "stats" },
	{ href: "/equipos", key: "teams" },
	{ href: "/promedios", key: "averages" },
	{ href: "/simulador", key: "simulator", enabled: FEATURES.simulator },
	{ href: "/metodologia", key: "methodology", enabled: FEATURES.methodology },
] as const;

const VISIBLE_ITEMS = ITEMS.filter(
	(item) => !("enabled" in item) || item.enabled,
);

export function NavLinks() {
	const t = useTranslations("Nav");
	const pathname = usePathname();
	const [open, setOpen] = useState(false);
	const wrapRef = useRef<HTMLDivElement>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: cerrar el menu al navegar
	useEffect(() => {
		setOpen(false);
	}, [pathname]);

	// Escape cierra el menu y devuelve el foco al boton.
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== "Escape") return;
			setOpen(false);
			wrapRef.current?.querySelector<HTMLElement>("button")?.focus();
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [open]);

	const isActive = (href: string) =>
		href === "/" ? pathname === "/" : pathname.startsWith(href);

	return (
		<div ref={wrapRef} className="contents">
			<span className="lg:hidden">
				<IconButton
					variant="dark"
					icon={open ? X : Menu}
					label={open ? t("close") : t("menu")}
					side="bottom"
					expanded={open}
					controls="menu-principal"
					onClick={() => setOpen((v) => !v)}
				/>
			</span>
			<nav
				id="menu-principal"
				aria-label={t("label")}
				className={cn(
					"absolute inset-x-0 top-full border-b-4 border-gold bg-pitch-deep px-[max(1rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_18px_30px_rgb(0_0_0/0.35)] lg:static lg:flex lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none",
					open ? "block" : "hidden lg:flex",
				)}
			>
				<ul className="mx-auto flex max-w-6xl flex-col lg:flex-row lg:gap-1">
					{VISIBLE_ITEMS.map((item) => (
						<li key={item.href}>
							<Link
								href={item.href}
								aria-current={isActive(item.href) ? "page" : undefined}
								className={cn(
									"on-dark flex min-h-12 items-center border-b border-white/15 px-1 text-base no-underline lg:min-h-11 lg:rounded-md lg:border-b-2 lg:border-transparent lg:px-3 lg:text-sm",
									isActive(item.href)
										? "font-bold text-chalk lg:border-gold"
										: "font-medium text-chalk/80 hover:text-chalk",
								)}
							>
								{t(item.key)}
							</Link>
						</li>
					))}
				</ul>
			</nav>
		</div>
	);
}
