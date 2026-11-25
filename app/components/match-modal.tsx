"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import {
	AlertTriangle,
	ArrowRightLeft,
	Goal,
	RectangleHorizontal,
	Skull,
	Target,
	X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

interface TeamInfo {
	name: string;
	short_code?: string | null;
	logo_url?: string | null;
}

interface MatchEvent {
	id: string | number;
	type: string;
	minute: number;
	player_name?: string;
	team?: string;
}

interface MatchModalProps {
	open: boolean;
	onClose: () => void;
	homeTeam: TeamInfo;
	awayTeam: TeamInfo;
	homeScore: number | null;
	awayScore: number | null;
	status: string;
	date: string;
	minute?: number | null;
	events?: MatchEvent[];
}

const eventIcons: Record<string, { icon: LucideIcon; color: string }> = {
	goal: { icon: Target, color: "text-primary" },
	yellow_card: { icon: RectangleHorizontal, color: "text-yellow-500" },
	red_card: { icon: AlertTriangle, color: "text-red-500" },
	substitution: { icon: ArrowRightLeft, color: "text-muted-foreground" },
	penalty: { icon: Goal, color: "text-chart-3" },
	own_goal: { icon: Skull, color: "text-destructive" },
};

export function MatchModal({
	open,
	onClose,
	homeTeam,
	awayTeam,
	homeScore,
	awayScore,
	status,
	date,
	minute,
	events = [],
}: MatchModalProps) {
	const t = useTranslations("Match");

	const [homeLogoError, setHomeLogoError] = useState(false);
	const [awayLogoError, setAwayLogoError] = useState(false);

	useEffect(() => {
		if (open) {
			const handler = (e: KeyboardEvent) => {
				if (e.key === "Escape") onClose();
			};
			document.addEventListener("keydown", handler);
			return () => document.removeEventListener("keydown", handler);
		}
	}, [open, onClose]);

	const isLive = status === "live";
	const isFinished = status === "finished";

	const matchDate = new Date(date);
	const formattedDate = matchDate.toLocaleDateString("es-AR", {
		year: "numeric",
		month: "long",
		day: "numeric",
	});
	const formattedTime = matchDate.toLocaleTimeString("es-AR", {
		hour: "2-digit",
		minute: "2-digit",
	});

	const statusLabel = isLive
		? `En vivo · ${minute ?? 0}'`
		: isFinished
			? "Finalizado"
			: "Programado";

	return (
		<AnimatePresence>
			{open && (
				<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
					{/* Backdrop */}
					<motion.div
						className="absolute inset-0 bg-black/60 backdrop-blur-sm"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={onClose}
					/>

					{/* Modal */}
					<motion.div
						className="relative w-full max-w-lg bg-card rounded-2xl border border-border/50 shadow-xl overflow-hidden"
						initial={{ scale: 0.95, opacity: 0 }}
						animate={{ scale: 1, opacity: 1 }}
						exit={{ scale: 0.95, opacity: 0 }}
						transition={{ duration: 0.25, ease: "easeOut" }}
					>
						{/* Close button */}
						<button
							type="button"
							onClick={onClose}
							className="absolute top-4 right-4 size-8 rounded-full bg-muted/80 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors z-10"
							aria-label={t("close")}
						>
							<X className="size-4" />
						</button>

						{/* Header with teams and score */}
						<div className="p-6 pb-4">
							<p className="text-xs font-medium text-muted-foreground text-center mb-4">
								{formattedDate} · {formattedTime}
							</p>

							<div className="flex items-center justify-center gap-6">
								{/* Home */}
								<div className="flex flex-col items-center gap-3 min-w-0 flex-1">
									{homeTeam.logo_url && !homeLogoError ? (
										<img
											src={homeTeam.logo_url}
											alt={homeTeam.name}
											className="size-16 object-contain"
											onError={() => setHomeLogoError(true)}
										/>
									) : (
										<div className="size-16 rounded-full bg-muted flex items-center justify-center">
											<span className="text-lg font-bold text-muted-foreground">
												{homeTeam.short_code?.charAt(0) ||
													homeTeam.name.charAt(0)}
											</span>
										</div>
									)}
									<p className="font-semibold text-sm text-center leading-tight">
										{homeTeam.short_code || homeTeam.name}
									</p>
								</div>

								{/* Score */}
								<div className="flex flex-col items-center shrink-0">
									<div className="flex items-center gap-3">
										<span className="text-3xl font-bold tabular-nums text-foreground">
											{homeScore ?? "-"}
										</span>
										<span className="text-base font-medium text-muted-foreground">
											{t("versus")}
										</span>
										<span className="text-3xl font-bold tabular-nums text-foreground">
											{awayScore ?? "-"}
										</span>
									</div>
									<span
										className={`mt-2 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
											isLive
												? "bg-primary/10 text-primary"
												: isFinished
													? "bg-muted text-muted-foreground"
													: "bg-secondary text-secondary-foreground"
										}`}
									>
										{statusLabel}
									</span>
								</div>

								{/* Away */}
								<div className="flex flex-col items-center gap-3 min-w-0 flex-1">
									{awayTeam.logo_url && !awayLogoError ? (
										<img
											src={awayTeam.logo_url}
											alt={awayTeam.name}
											className="size-16 object-contain"
											onError={() => setAwayLogoError(true)}
										/>
									) : (
										<div className="size-16 rounded-full bg-muted flex items-center justify-center">
											<span className="text-lg font-bold text-muted-foreground">
												{awayTeam.short_code?.charAt(0) ||
													awayTeam.name.charAt(0)}
											</span>
										</div>
									)}
									<p className="font-semibold text-sm text-center leading-tight">
										{awayTeam.short_code || awayTeam.name}
									</p>
								</div>
							</div>
						</div>

						{/* Events timeline */}
						<div className="border-t border-border/50 px-6 py-4">
							<h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
								{t("events")}
							</h3>

							{events.length === 0 ? (
								<p className="text-sm text-muted-foreground py-4 text-center">
									{t("noEvents")}
								</p>
							) : (
								<div className="space-y-2.5 max-h-[300px] overflow-y-auto">
									{events.map((event) => {
										const iconEntry = eventIcons[event.type];
										const IconComponent = iconEntry?.icon;
										return (
											<div
												key={event.id}
												className="flex items-center gap-3 text-sm"
											>
												{IconComponent ? (
													<IconComponent
														className={`size-4 ${iconEntry.color}`}
													/>
												) : (
													<span className="text-base text-muted-foreground">
														•
													</span>
												)}
												<span className="font-mono text-xs text-muted-foreground w-8 shrink-0">
													{event.minute}&apos;
												</span>
												<span className="font-medium">
													{event.player_name || "Jugador"}
												</span>
											</div>
										);
									})}
								</div>
							)}
						</div>

						{/* Footer */}
						<div className="px-6 pb-5 pt-1">
							<button
								type="button"
								onClick={onClose}
								className="w-full py-2.5 rounded-xl bg-secondary hover:bg-secondary/80 text-sm font-medium transition-colors"
							>
								{t("close")}
							</button>
						</div>
					</motion.div>
				</div>
			)}
		</AnimatePresence>
	);
}
