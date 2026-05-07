"use client";

import { motion } from "framer-motion";
import {
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Home,
	Settings,
	Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { LeagueWithName } from "@/app/lib/data";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./color-picker";

interface SidebarProps {
	leagues: LeagueWithName[];
}

export function Sidebar({ leagues }: SidebarProps) {
	const t = useTranslations("Sidebar");
	const tSettings = useTranslations("Settings");
	const pathname = usePathname();
	const [expanded, setExpanded] = useState(true);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [competitionsOpen, setCompetitionsOpen] = useState(false);

	return (
		<motion.aside
			animate={{ width: expanded ? 256 : 80 }}
			transition={{ duration: 0.3, ease: "easeInOut" }}
			className={cn(
				"relative flex-col h-screen bg-sidebar shrink-0 overflow-hidden hidden lg:flex",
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

			{/* Logo — clickable to toggle competitions */}
			<button
				type="button"
				onClick={() => setCompetitionsOpen((v) => !v)}
				className={cn(
					"group flex items-center transition-transform hover:scale-110 cursor-pointer",
					expanded
						? "relative px-4 py-5"
						: "absolute top-0 left-0 w-20 h-20 justify-center z-20",
				)}
				aria-expanded={competitionsOpen}
				aria-label={t("competitions")}
			>
				<Image
					src={expanded ? "/logos/logo-large.png" : "/logos/logo-short.png"}
					alt="Futbolytics"
					width={expanded ? 160 : 128}
					height={expanded ? 36 : 128}
					className="object-contain"
					priority
				/>
				{!expanded && (
					<ChevronDown className="absolute -bottom-0.5 right-1 size-3 opacity-0 group-hover:opacity-100 transition-opacity text-sidebar-foreground/60" />
				)}
			</button>

			{/* Competitions dropdown (when toggled) */}
			{competitionsOpen && (
				<div className="px-2 pb-2 space-y-0.5">
					{leagues.map((league) => (
						<Link
							key={league.id}
							href={`/${league.slug}`}
							className={cn(
								"flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-200",
								"text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
								pathname === `/${league.slug}` &&
									"bg-sidebar-primary/20 text-sidebar-primary font-bold",
								!expanded && "justify-center px-2",
							)}
							title={!expanded ? league.name : undefined}
						>
							{league.logo_url ? (
								<Image
									src={league.logo_url}
									width={20}
									height={20}
									alt={league.name}
									className="object-contain shrink-0"
								/>
							) : (
								<div className="size-5 shrink-0 rounded-full bg-sidebar-accent" />
							)}
							{expanded && <span className="truncate">{league.name}</span>}
						</Link>
					))}
				</div>
			)}

			{/* Nav items */}
			<nav
				className={cn(
					"flex-1 px-2 py-2 space-y-1 overflow-y-auto",
					!expanded && "mt-20",
				)}
			>
				{/* Home */}
				<Link
					href="/"
					className={cn(
						"flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-200 group relative",
						"text-sidebar-foreground/80 hover:bg-sidebar-accent/50",
						pathname === "/" && "bg-sidebar-primary/20 font-bold",
						!expanded && "justify-center",
					)}
					title={!expanded ? t("home") : undefined}
				>
					<Home className="size-[18px] shrink-0" />
					{expanded && <span className="truncate">{t("home")}</span>}
					{pathname === "/" && !expanded && (
						<span className="absolute right-1.5 top-1/2 -translate-y-1/2 size-2 rounded-full bg-primary-foreground" />
					)}
				</Link>

				{/* Teams */}
				<Link
					href="/equipos"
					className={cn(
						"flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-200 group relative",
						"text-sidebar-foreground/80 hover:bg-sidebar-accent/50",
						pathname === "/equipos" && "bg-sidebar-primary/20 font-bold",
						!expanded && "justify-center",
					)}
					title={!expanded ? t("teams") : undefined}
				>
					<Users className="size-[18px] shrink-0" />
					{expanded && <span className="truncate">{t("teams")}</span>}
					{pathname === "/equipos" && !expanded && (
						<span className="absolute right-1.5 top-1/2 -translate-y-1/2 size-2 rounded-full bg-primary-foreground" />
					)}
				</Link>
			</nav>

			{/* Settings + ColorPicker */}
			<div className="px-2 py-3 border-t border-white/10">
				<button
					type="button"
					onClick={() => setSettingsOpen((v) => !v)}
					className={cn(
						"flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 w-full",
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
