"use client";

import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface MatchCardProps {
	homeTeam: {
		name: string;
		short_code?: string | null;
		logo_url?: string | null;
	};
	awayTeam: {
		name: string;
		short_code?: string | null;
		logo_url?: string | null;
	};
	homeScore: number | null;
	awayScore: number | null;
	status: string;
	date: string;
	minute?: number | null;
	onClick?: () => void;
}

export function MatchCard({
	homeTeam,
	awayTeam,
	homeScore,
	awayScore,
	status,
	date,
	minute,
	onClick,
}: MatchCardProps) {
	const t = useTranslations("Fixtures");
	const isLive = status === "live";
	const isFinished = status === "finished";
	const [homeLogoError, setHomeLogoError] = useState(false);
	const [awayLogoError, setAwayLogoError] = useState(false);
	const time = new Date(date).toLocaleTimeString("es-AR", {
		hour: "2-digit",
		minute: "2-digit",
	});

	return (
		<motion.button
			type="button"
			whileHover={{ scale: 1.02, y: -2 }}
			whileTap={{ scale: 0.98 }}
			onClick={onClick}
			className={cn(
				"w-full flex items-center justify-between p-4 rounded-2xl border transition-colors text-left",
				"bg-card/90 backdrop-blur-sm border-border/50 shadow-sm",
				"hover:shadow-md hover:border-border/80",
				isLive && "ring-1 ring-primary/30 shadow-primary/5",
			)}
		>
			{/* Home team */}
			<div className="flex flex-col items-center gap-1.5 min-w-0 flex-1">
				<div className="size-16 flex items-center justify-center overflow-hidden shrink-0">
					{homeTeam.logo_url && !homeLogoError ? (
						<img
							src={homeTeam.logo_url}
							alt={homeTeam.name}
							className="size-16 object-contain"
							onError={() => setHomeLogoError(true)}
						/>
					) : (
						<span className="text-base font-bold text-muted-foreground">
							{homeTeam.short_code?.charAt(0) || homeTeam.name.charAt(0)}
						</span>
					)}
				</div>
				<p className="font-extrabold text-xs tracking-tight text-center leading-tight text-foreground max-w-[80px] truncate">
					{homeTeam.short_code || homeTeam.name}
				</p>
			</div>

			{/* Score / Time */}
			<div className="flex flex-col items-center min-w-[90px] shrink-0">
				{/* Versus gradient bar */}
				<div className="w-full h-1 rounded-full bg-linear-to-r from-primary via-muted-foreground/20 to-chart-2 mb-2" />

				{(isFinished || isLive) && homeScore != null && awayScore != null ? (
					<span
						className={cn(
							"text-xl font-bold tabular-nums",
							isLive ? "text-primary" : "text-foreground",
						)}
					>
						{homeScore} - {awayScore}
					</span>
				) : (
					<span className="text-sm font-medium text-muted-foreground">
						{time}
					</span>
				)}

				<span
					className={cn(
						"text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1.5",
						isLive && "bg-primary/15 text-primary",
						isFinished && "bg-muted text-muted-foreground",
						!isLive && !isFinished && "bg-secondary text-secondary-foreground",
					)}
				>
					{isLive
						? `${minute ?? 0}'`
						: isFinished
							? t("finished")
							: t("scheduled")}
				</span>
			</div>

			{/* Away team */}
			<div className="flex flex-col items-center gap-1.5 min-w-0 flex-1">
				<div className="size-16 flex items-center justify-center overflow-hidden shrink-0">
					{awayTeam.logo_url && !awayLogoError ? (
						<img
							src={awayTeam.logo_url}
							alt={awayTeam.name}
							className="size-16 object-contain"
							onError={() => setAwayLogoError(true)}
						/>
					) : (
						<span className="text-base font-bold text-muted-foreground">
							{awayTeam.short_code?.charAt(0) || awayTeam.name.charAt(0)}
						</span>
					)}
				</div>
				<p className="font-extrabold text-xs tracking-tight text-center leading-tight text-foreground max-w-[80px] truncate">
					{awayTeam.short_code || awayTeam.name}
				</p>
			</div>
		</motion.button>
	);
}
