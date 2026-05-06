"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type StandingRow = {
	position: number;
	team: {
		id: string;
		name: string;
		slug: string;
		short_code: string | null;
		logo_url: string | null;
	};
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goals_for: number;
	goals_against: number;
	goal_difference: number;
	group: string;
	form: string[];
};

function PositionIndicator({ position }: { position: number }) {
	let className = "";

	if (position <= 4) {
		className =
			"bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/20";
	} else if (position <= 6) {
		className = "bg-chart-2 text-white font-bold";
	} else if (position >= 25) {
		className = "bg-destructive text-destructive-foreground font-bold";
	} else {
		className = "bg-muted text-muted-foreground";
	}

	return (
		<div
			className={cn(
				"size-7 rounded-full flex items-center justify-center text-xs",
				className,
			)}
		>
			{position}
		</div>
	);
}

function FormBadge({ result }: { result: string }) {
	const map: Record<string, { label: string; className: string }> = {
		W: { label: "W", className: "bg-green-500 text-white" },
		D: { label: "D", className: "bg-gray-400 text-white" },
		L: { label: "L", className: "bg-red-500 text-white" },
	};
	const r = result?.toUpperCase() || "";
	const config = map[r] || {
		label: r,
		className: "bg-muted text-muted-foreground",
	};

	return (
		<div
			className={cn(
				"size-5 rounded-full flex items-center justify-center text-[10px] font-bold",
				config.className,
			)}
		>
			{config.label}
		</div>
	);
}

interface StandingsTableProps {
	tabs: {
		key: string;
		label: string;
		data: StandingRow[];
	}[];
	defaultTab?: string;
	title: string;
	columnLabels: {
		position: string;
		team: string;
		points: string;
		played: string;
		won: string;
		drawn: string;
		lost: string;
		goalDifference: string;
	};
}

export function StandingsTable({
	tabs,
	defaultTab = "A",
	title,
	columnLabels,
}: StandingsTableProps) {
	return (
		<Card className="overflow-hidden border-border/50 shadow-sm rounded-2xl bg-card/90 backdrop-blur-sm">
			<CardHeader className="bg-linear-to-r from-card to-muted/30 pb-4">
				<CardTitle className="text-lg font-semibold tracking-tight flex items-center gap-2">
					{title}
				</CardTitle>
			</CardHeader>
			<CardContent className="pt-4">
				<Tabs defaultValue={defaultTab}>
					<TabsList className="w-full bg-muted/60 p-1 rounded-lg">
						{tabs.map((tab) => (
							<TabsTrigger
								key={tab.key}
								value={tab.key}
								className="flex-1 text-xs font-medium rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm transition-all"
							>
								{tab.label}
							</TabsTrigger>
						))}
					</TabsList>
					{tabs.map((tab) => (
						<TabsContent key={tab.key} value={tab.key} className="mt-4">
							<AnimatePresence mode="wait">
								<motion.div
									key={tab.key}
									initial={{ opacity: 0, y: 8 }}
									animate={{ opacity: 1, y: 0 }}
									exit={{ opacity: 0, y: -8 }}
									transition={{ duration: 0.2 }}
									className="overflow-auto max-h-[500px]"
								>
									<table className="w-full text-sm">
										<thead className="sticky top-0 bg-card z-10">
											<tr className="text-muted-foreground border-b border-border">
												<th className="text-left py-2.5 pl-1 w-10">
													{columnLabels.position}
												</th>
												<th className="text-left py-2.5">
													{columnLabels.team}
												</th>
												<th className="text-center py-2.5 w-10">
													{columnLabels.points}
												</th>
												<th className="text-center py-2.5 w-8">
													{columnLabels.played}
												</th>
												<th className="text-center py-2.5 w-8">
													{columnLabels.won}
												</th>
												<th className="text-center py-2.5 w-8">
													{columnLabels.drawn}
												</th>
												<th className="text-center py-2.5 w-8">
													{columnLabels.lost}
												</th>
												<th className="text-center py-2.5 w-10">
													{columnLabels.goalDifference}
												</th>
												<th className="text-center py-2.5 w-28">Forma</th>
											</tr>
										</thead>
										<tbody>
											{tab.data.map((row, idx) => (
												<tr
													key={row.team.id}
													className={cn(
														"border-b border-border/50 transition-colors duration-200",
														"hover:bg-secondary/50",
														idx % 2 === 0 && "bg-card",
														idx % 2 === 1 && "bg-muted/20",
													)}
												>
													<td className="py-2.5 pl-1">
														<PositionIndicator position={row.position} />
													</td>
													<td className="py-2.5">
														<div className="flex items-center gap-2.5">
															{row.team.logo_url && (
																<img
																	src={row.team.logo_url}
																	alt={row.team.name}
																	className="size-5 object-contain"
																/>
															)}
															<span className="font-medium truncate max-w-[120px]">
																{row.team.short_code || row.team.name}
															</span>
														</div>
													</td>
													<td className="text-center">
														<span className="text-lg font-bold text-foreground">
															{row.points}
														</span>
													</td>
													<td className="text-center text-muted-foreground">
														{row.played}
													</td>
													<td className="text-center text-muted-foreground">
														{row.won}
													</td>
													<td className="text-center text-muted-foreground">
														{row.drawn}
													</td>
													<td className="text-center text-muted-foreground">
														{row.lost}
													</td>
													<td className="text-center">
														<span
															className={cn(
																"text-xs font-semibold",
																row.goal_difference > 0 && "text-green-600",
																row.goal_difference < 0 && "text-red-500",
																row.goal_difference === 0 &&
																	"text-muted-foreground",
															)}
														>
															{row.goal_difference > 0 ? "+" : ""}
															{row.goal_difference}
														</span>
													</td>
													<td className="text-center">
														<div className="flex items-center justify-center gap-1">
															{row.form
																?.slice(-5)
																.map((r: string, i: number) => (
																	<FormBadge
																		// biome-ignore lint/suspicious/noArrayIndexKey: form results are static W/D/L strings, index is stable
																		key={`form-${row.team.id}-${i}`}
																		result={r}
																	/>
																))}
														</div>
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</motion.div>
							</AnimatePresence>
						</TabsContent>
					))}
				</Tabs>
			</CardContent>
		</Card>
	);
}
