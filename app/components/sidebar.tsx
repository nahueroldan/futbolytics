"use client";

import {
	Calendar,
	ChevronLeft,
	ChevronRight,
	LayoutDashboard,
	Settings,
	Shield,
	Trophy,
	Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./color-picker";

export function Sidebar() {
	const t = useTranslations("Sidebar");
	const tSettings = useTranslations("Settings");
	const pathname = usePathname();
	const [expanded, setExpanded] = useState(true);
	const [settingsOpen, setSettingsOpen] = useState(false);

	const items = [
		{
			icon: LayoutDashboard,
			label: t("dashboard"),
			href: "/",
			id: "dashboard",
		},
		{
			icon: Calendar,
			label: t("matches"),
			href: "/partidos",
			id: "matches",
		},
		{
			icon: Shield,
			label: t("standings"),
			href: "/clasificacion",
			id: "standings",
		},
		{
			icon: Users,
			label: t("teams"),
			href: "/equipos",
			id: "teams",
		},
	];

	return (
		<aside
			className={cn(
				"relative flex flex-col h-screen bg-gradient-to-b from-sidebar via-sidebar to-sidebar-accent transition-all duration-300",
				expanded ? "w-64" : "w-16",
			)}
		>
			{/* Toggle */}
			<button
				type="button"
				onClick={() => setExpanded((v) => !v)}
				className="absolute -right-3 top-6 size-6 rounded-full bg-card border border-border shadow-sm flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors z-10"
				aria-label={expanded ? "Colapsar sidebar" : "Expandir sidebar"}
			>
				{expanded ? (
					<ChevronLeft className="size-3" />
				) : (
					<ChevronRight className="size-3" />
				)}
			</button>

			{/* Logo */}
			<div
				className={cn(
					"flex items-center gap-3 px-4 py-5",
					!expanded && "justify-center px-2",
				)}
			>
				<div className="size-10 rounded-xl bg-gradient-to-br from-primary to-chart-3 flex items-center justify-center text-lg font-bold text-primary-foreground shadow-lg shadow-primary/20 shrink-0">
					<Trophy className="size-5" />
				</div>
				{expanded && (
					<div className="overflow-hidden">
						<h2 className="text-lg font-bold text-sidebar-foreground truncate">
							Futbolytics
						</h2>
						<p className="text-xs text-sidebar-foreground/60 truncate">
							Liga Profesional
						</p>
					</div>
				)}
			</div>

			{/* Nav items */}
			<nav className="flex-1 px-2 py-2 space-y-1">
				{items.map((item) => {
					const Icon = item.icon;
					const isActive = pathname === item.href;
					return (
						<Link
							key={item.id}
							href={item.href}
							className={cn(
								"flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group relative",
								"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:scale-105 hover:shadow-lg",
								isActive &&
									"bg-gradient-to-r from-primary to-primary/80 text-primary-foreground shadow-md",
							)}
							title={!expanded ? item.label : undefined}
						>
							<Icon
								className={cn(
									"size-[18px] shrink-0 transition-transform",
									!isActive && "group-hover:scale-110",
								)}
							/>
							{expanded && <span className="truncate">{item.label}</span>}
							{isActive && expanded && (
								<span className="ml-auto size-2 rounded-full bg-primary-foreground animate-pulse-dot" />
							)}
							{!expanded && isActive && (
								<span className="absolute right-1.5 top-1/2 -translate-y-1/2 size-2 rounded-full bg-primary-foreground animate-pulse-dot" />
							)}
						</Link>
					);
				})}
			</nav>

			{/* Settings + ColorPicker */}
			<div className="px-2 py-3 border-t border-sidebar-border/30">
				<button
					type="button"
					onClick={() => setSettingsOpen((v) => !v)}
					className={cn(
						"flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 w-full",
						"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent",
						settingsOpen && "bg-sidebar-accent text-sidebar-accent-foreground",
						!expanded && "justify-center",
					)}
					title={!expanded ? t("settings") : undefined}
				>
					<Settings
						className={cn(
							"size-[18px] shrink-0",
							settingsOpen && "animate-spin",
						)}
						style={{ animationDuration: "3s" }}
					/>
					{expanded && <span>{t("settings")}</span>}
				</button>

				{expanded && settingsOpen && (
					<div className="mt-3 px-3 py-3 rounded-lg bg-sidebar-accent/50">
						<p className="text-xs font-semibold text-sidebar-foreground/70 mb-2 uppercase tracking-wider">
							{tSettings("colorTheme")}
						</p>
						<ColorPicker expanded />
					</div>
				)}
				{!expanded && <ColorPicker expanded={false} />}
			</div>
		</aside>
	);
}
