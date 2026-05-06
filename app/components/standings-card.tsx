import { getTranslations } from "next-intl/server";
import { fadeInUp } from "@/app/lib/animations";
import { getAnnualStandings, getStandings } from "@/app/lib/data";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

function PositionIndicator({ position }: { position: number }) {
	const variant: "default" | "secondary" | "destructive" | "outline" =
		"outline";
	let className = "";

	if (position <= 4) {
		className = "bg-primary/15 text-primary border-primary/20 font-bold";
	} else if (position <= 6) {
		className = "bg-chart-4/15 text-chart-4 border-chart-4/20 font-bold";
	} else if (position >= 25) {
		className =
			"bg-destructive/15 text-destructive border-destructive/20 font-bold";
	} else {
		className = "bg-muted text-muted-foreground border-transparent";
	}

	return (
		<Badge
			variant={variant}
			className={cn(
				"w-7 h-7 rounded-full flex items-center justify-center p-0 text-xs",
				className,
			)}
		>
			{position}
		</Badge>
	);
}

export async function StandingsCard() {
	const t = await getTranslations("Standings");
	const [zoneA, zoneB, promedios, anual] = await Promise.all([
		getStandings("A"),
		getStandings("B"),
		getStandings("Promedios - Relegation"),
		getAnnualStandings(),
	]);

	const tabs = [
		{ key: "A" as const, label: t("zoneA"), data: zoneA },
		{ key: "B" as const, label: t("zoneB"), data: zoneB },
		{ key: "promedios" as const, label: t("promedios"), data: promedios },
		{ key: "anual" as const, label: t("anual"), data: anual },
	];

	return (
		<Card
			className={cn(fadeInUp, "overflow-hidden border-border/60 shadow-sm")}
		>
			<CardHeader className="bg-linear-to-r from-card to-muted/30 pb-4">
				<CardTitle className="text-lg font-semibold tracking-tight flex items-center gap-2">
					{t("title")}
				</CardTitle>
			</CardHeader>
			<CardContent className="pt-4">
				<Tabs defaultValue="A">
					<TabsList className="w-full bg-muted/60 p-1 rounded-lg">
						{tabs.map((tab) => (
							<TabsTrigger
								key={tab.key}
								value={tab.key}
								className="flex-1 text-xs font-medium rounded-md data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground transition-all"
							>
								{tab.label}
							</TabsTrigger>
						))}
					</TabsList>
					{tabs.map((tab) => (
						<TabsContent key={tab.key} value={tab.key} className="mt-4">
							<div className="overflow-x-auto">
								<table className="w-full text-sm">
									<thead>
										<tr className="text-muted-foreground border-b border-border">
											<th className="text-left py-2.5 pl-1 w-10">
												{t("position")}
											</th>
											<th className="text-left py-2.5">{t("team")}</th>
											<th className="text-center py-2.5 w-10">{t("points")}</th>
											<th className="text-center py-2.5 w-8">{t("played")}</th>
											<th className="text-center py-2.5 w-8">{t("won")}</th>
											<th className="text-center py-2.5 w-8">{t("drawn")}</th>
											<th className="text-center py-2.5 w-8">{t("lost")}</th>
											<th className="text-center py-2.5 w-10">
												{t("goalDifference")}
											</th>
										</tr>
									</thead>
									<tbody>
										{tab.data.map((row, idx) => (
											<tr
												key={row.team.id}
												className={cn(
													"border-b border-border/50 transition-colors duration-200",
													"hover:bg-muted/60",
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
												<td className="text-center font-bold text-foreground">
													{row.points}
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
													<Badge
														variant={
															row.goal_difference > 0
																? "default"
																: row.goal_difference < 0
																	? "destructive"
																	: "secondary"
														}
														className="text-xs font-semibold"
													>
														{row.goal_difference > 0 ? "+" : ""}
														{row.goal_difference}
													</Badge>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</TabsContent>
					))}
				</Tabs>
			</CardContent>
		</Card>
	);
}
