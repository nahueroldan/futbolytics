"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
	ChevronLeft,
	ChevronRight,
	LayoutDashboard,
	Settings,
	Users,
} from "lucide-react";
import Image from "next/image";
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
	const [competitionsOpen, setCompetitionsOpen] = useState(false);

	const items = [
		{
			icon: LayoutDashboard,
			label: t("home"),
			href: "/",
			id: "home",
		},
		{
			icon: Users,
			label: t("teams"),
			href: "/equipos",
			id: "teams",
		},
	];

	const competitions = [
		{ label: t("ligaProfesional"), active: true },
		{ label: t("copaArgentina"), active: false },
		{ label: t("libertadores"), active: false },
	];

	return (
		<motion.aside
			animate={{ width: expanded ? 256 : 64 }}
			transition={{ duration: 0.3, ease: "easeInOut" }}
			className={cn(
				"relative flex flex-col h-screen bg-sidebar shrink-0 overflow-hidden",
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

			{/* Logo + Competition selector */}
			<div className={cn("px-4 py-5", !expanded && "px-2")}>
				<button
					type="button"
					onClick={() => setCompetitionsOpen((v) => !v)}
					className={cn(
						"flex items-center gap-3 w-full transition-colors",
						!expanded && "justify-center",
					)}
				>
					<div className="size-10 rounded-xl bg-linear-to-br from-primary to-emerald-700 flex items-center justify-center shadow-lg shadow-primary/20 shrink-0 overflow-hidden">
						<Image
							src="/logos/logo-short.png"
							alt="Futbolytics"
							width={40}
							height={40}
							className="size-full object-contain"
						/>
					</div>
					{expanded && (
						<div className="overflow-hidden text-left">
							<h2 className="text-lg font-[900] tracking-tighter uppercase text-sidebar-foreground truncate">
								Futbolytics
							</h2>
							<p className="text-xs text-sidebar-foreground/60 truncate">
								{t("competitions")}
							</p>
						</div>
					)}
				</button>

				{/* Competitions dropdown */}
				<AnimatePresence>
					{competitionsOpen && expanded && (
						<motion.div
							initial={{ height: 0, opacity: 0 }}
							animate={{ height: "auto", opacity: 1 }}
							exit={{ height: 0, opacity: 0 }}
							transition={{ duration: 0.25 }}
							className="overflow-hidden"
						>
							<div className="mt-3 space-y-0.5">
								{competitions.map((comp) => (
									<button
										key={comp.label}
										type="button"
										className={cn(
											"w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-all",
											comp.active
												? "bg-primary/20 text-primary"
												: "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
										)}
									>
										{comp.label}
									</button>
								))}
							</div>
						</motion.div>
					)}
				</AnimatePresence>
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
								"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
								isActive &&
									"bg-linear-to-r from-primary to-primary/80 text-primary-foreground shadow-md",
							)}
							title={!expanded ? item.label : undefined}
						>
							<Icon className="size-[18px] shrink-0" />
							{expanded && <span className="truncate">{item.label}</span>}
							{isActive && !expanded && (
								<span className="absolute right-1.5 top-1/2 -translate-y-1/2 size-2 rounded-full bg-primary-foreground" />
							)}
						</Link>
					);
				})}
			</nav>

			{/* Settings + ColorPicker */}
			<div className="px-2 py-3 border-t border-white/10">
				<button
					type="button"
					onClick={() => setSettingsOpen((v) => !v)}
					className={cn(
						"flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 w-full",
						"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
						settingsOpen &&
							"bg-sidebar-accent/80 text-sidebar-accent-foreground",
						!expanded && "justify-center",
					)}
					title={!expanded ? t("settings") : undefined}
				>
					<Settings className="size-[18px] shrink-0" />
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
		</motion.aside>
	);
}
