"use client";

import { motion } from "framer-motion";
import {
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Settings,
	Trophy,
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

	const isActive = pathname === "/";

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

			{/* Logo */}
			<div
				className={cn(
					"px-4 py-5 flex items-center",
					!expanded && "px-2 justify-center",
				)}
			>
				<Image
					src={expanded ? "/logos/logo-large.png" : "/logos/logo-short.png"}
					alt="Futbolytics"
					width={expanded ? 160 : 32}
					height={expanded ? 36 : 32}
					className="object-contain"
					priority
				/>
			</div>

			{/* Nav items */}
			<nav className="flex-1 px-2 py-2 space-y-1 overflow-y-auto">
				{/* Dashboard link */}
				<Link
					href="/"
					className={cn(
						"flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group relative",
						"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
						isActive &&
							"bg-sidebar-primary/20 text-sidebar-primary rounded-xl font-bold",
						!expanded && "justify-center",
					)}
					title={!expanded ? t("dashboard") : undefined}
				>
					<Trophy className="size-[18px] shrink-0" />
					{expanded && <span className="truncate">{t("dashboard")}</span>}
					{isActive && !expanded && (
						<span className="absolute right-1.5 top-1/2 -translate-y-1/2 size-2 rounded-full bg-primary-foreground" />
					)}
				</Link>

				{/* Competitions dropdown */}
				{expanded && (
					<>
						<button
							type="button"
							onClick={() => setCompetitionsOpen((v) => !v)}
							className={cn(
								"flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 w-full",
								"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
								competitionsOpen && "bg-sidebar-accent/50",
							)}
						>
							<span className="truncate">{t("competitions")}</span>
							<ChevronDown
								className={cn(
									"size-4 ml-auto transition-transform",
									competitionsOpen && "rotate-180",
								)}
							/>
						</button>

						{competitionsOpen && (
							<div className="pl-4 space-y-0.5">
								{leagues.map((league) => (
									<Link
										key={league.id}
										href={`/${league.slug}`}
										className={cn(
											"flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-200",
											"text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
											pathname === `/${league.slug}` &&
												"bg-sidebar-primary/20 text-sidebar-primary font-bold",
										)}
									>
										{league.logo_url ? (
											<Image
												src={league.logo_url}
												width={18}
												height={18}
												alt={league.name}
												className="object-contain shrink-0"
											/>
										) : (
											<div className="size-[18px] shrink-0 rounded-full bg-sidebar-accent" />
										)}
										<span className="truncate">{league.name}</span>
									</Link>
								))}
							</div>
						)}
					</>
				)}

				{!expanded && (
					<button
						type="button"
						className={cn(
							"flex items-center justify-center w-full px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
							"text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
						)}
						title={t("competitions")}
					>
						<Trophy className="size-[18px] shrink-0" />
					</button>
				)}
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
