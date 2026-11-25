"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MatchCard } from "./match-card";
import { MatchModal } from "./match-modal";

interface Fixture {
	id: string | number;
	match_date: string;
	round: number;
	status: string;
	home_score: number | null;
	away_score: number | null;
	minute?: number | null;
	home_team: {
		name: string;
		short_code?: string | null;
		logo_url?: string | null;
	};
	away_team: {
		name: string;
		short_code?: string | null;
		logo_url?: string | null;
	};
	events?: MatchEvent[];
}

interface MatchEvent {
	id: string | number;
	type: string;
	minute: number;
	player_name?: string;
	team?: string;
}

interface FixturesCardProps {
	/** Fechas de la fase en curso (no de toda la temporada). */
	rounds: number[];
	/** Fecha inicial: la ultima con partidos iniciados o jugados en la fase en curso. */
	defaultRound?: number | null;
	phaseKind?: "regular" | "playoff" | "desempate";
	fixtures: Fixture[];
}

/** En zonas el round es la fecha; en playoffs es la instancia (octavos..final). */
function formatRoundLabel(
	round: number,
	phaseKind: FixturesCardProps["phaseKind"],
	t: ReturnType<typeof useTranslations<"Fixtures">>,
) {
	if (phaseKind === "playoff")
		return round >= 1 && round <= 4
			? t(`stage${round}` as "stage1")
			: t("playoffs");
	return `${t("round")} ${round}`;
}

export function FixturesCard({
	rounds,
	defaultRound,
	phaseKind = "regular",
	fixtures,
}: FixturesCardProps) {
	const t = useTranslations("Fixtures");
	const [selectedRound, setSelectedRound] = useState(
		defaultRound ?? rounds[rounds.length - 1] ?? 1,
	);
	const [activeTab, setActiveTab] = useState<"live" | "upcoming" | "finished">(
		"upcoming",
	);
	const [selectedMatch, setSelectedMatch] = useState<Fixture | null>(null);

	const currentRoundFixtures = fixtures.filter(
		(f) => f.round === selectedRound,
	);

	const liveMatches = currentRoundFixtures.filter((f) => f.status === "live");
	const upcomingMatches = currentRoundFixtures.filter(
		(f) => f.status === "scheduled",
	);
	const finishedMatches = currentRoundFixtures.filter(
		(f) => f.status === "finished",
	);

	const tabs = [
		{ key: "live" as const, label: t("live"), count: liveMatches.length },
		{
			key: "upcoming" as const,
			label: t("scheduled"),
			count: upcomingMatches.length,
		},
		{
			key: "finished" as const,
			label: t("finished"),
			count: finishedMatches.length,
		},
	];

	const currentIndex = rounds.indexOf(selectedRound);

	const goPrev = () => {
		if (currentIndex > 0) setSelectedRound(rounds[currentIndex - 1]);
	};

	const goNext = () => {
		if (currentIndex < rounds.length - 1)
			setSelectedRound(rounds[currentIndex + 1]);
	};

	const displayMatches =
		activeTab === "live"
			? liveMatches
			: activeTab === "upcoming"
				? upcomingMatches
				: finishedMatches;

	return (
		<>
			<Card className="overflow-hidden border-border/50 shadow-sm rounded-2xl bg-card/90 backdrop-blur-sm">
				<CardHeader className="bg-linear-to-r from-card to-muted/30 pb-4">
					<div className="flex items-center justify-between">
						<CardTitle className="text-lg font-semibold tracking-tight">
							{t("title")}
						</CardTitle>
						<div className="flex items-center gap-1">
							<button
								type="button"
								onClick={goPrev}
								disabled={currentIndex <= 0}
								className="size-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted disabled:opacity-30 transition-colors"
								aria-label="Jornada anterior"
							>
								<ChevronLeft className="size-4" />
							</button>
							<span className="text-sm font-semibold px-2 min-w-[80px] text-center">
								{formatRoundLabel(selectedRound, phaseKind, t)}
							</span>
							<button
								type="button"
								onClick={goNext}
								disabled={currentIndex >= rounds.length - 1}
								className="size-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted disabled:opacity-30 transition-colors"
								aria-label="Siguiente jornada"
							>
								<ChevronRight className="size-4" />
							</button>
						</div>
					</div>
				</CardHeader>
				<CardContent className="pt-4">
					{/* Tabs pills */}
					<div className="flex gap-2 mb-4">
						{tabs.map((tab) => (
							<button
								key={tab.key}
								type="button"
								onClick={() => setActiveTab(tab.key)}
								className={cn(
									"flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all",
									activeTab === tab.key
										? "bg-primary text-primary-foreground shadow-sm"
										: "bg-muted text-muted-foreground hover:bg-muted/80",
								)}
							>
								{tab.key === "live" && tab.count > 0 && (
									<span className="relative flex size-2">
										<span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-foreground opacity-75" />
										<span className="relative inline-flex rounded-full size-2 bg-primary-foreground" />
									</span>
								)}
								{tab.label}
								{tab.count > 0 && (
									<span
										className={cn(
											"ml-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full",
											activeTab === tab.key
												? "bg-primary-foreground/20 text-primary-foreground"
												: "bg-background text-muted-foreground",
										)}
									>
										{tab.count}
									</span>
								)}
							</button>
						))}
					</div>

					<AnimatePresence mode="wait">
						<motion.div
							key={activeTab}
							initial={{ opacity: 0, y: 8 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0, y: -8 }}
							transition={{ duration: 0.2 }}
							className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1"
						>
							{displayMatches.length === 0 && (
								<div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
									<p className="text-sm font-medium">
										No hay partidos en esta categoría
									</p>
								</div>
							)}
							{displayMatches.map((f) => (
								<MatchCard
									key={f.id}
									homeTeam={f.home_team}
									awayTeam={f.away_team}
									homeScore={f.home_score}
									awayScore={f.away_score}
									status={f.status}
									date={f.match_date}
									minute={f.minute}
									onClick={() => setSelectedMatch(f)}
								/>
							))}
						</motion.div>
					</AnimatePresence>
				</CardContent>
			</Card>

			{/* Match Modal */}
			<MatchModal
				open={selectedMatch !== null}
				onClose={() => setSelectedMatch(null)}
				homeTeam={
					selectedMatch?.home_team ?? {
						name: "",
						short_code: null,
						logo_url: null,
					}
				}
				awayTeam={
					selectedMatch?.away_team ?? {
						name: "",
						short_code: null,
						logo_url: null,
					}
				}
				homeScore={selectedMatch?.home_score ?? null}
				awayScore={selectedMatch?.away_score ?? null}
				status={selectedMatch?.status ?? "scheduled"}
				date={selectedMatch?.match_date ?? ""}
				minute={selectedMatch?.minute ?? null}
				events={selectedMatch?.events ?? []}
			/>
		</>
	);
}
