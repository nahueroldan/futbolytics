import { CircleDot, RectangleHorizontal, Target } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { fadeInUp } from "@/app/lib/animations";
import { getTopPlayers } from "@/app/lib/data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TopScorersProps {
	statType: "goals" | "assists" | "yellow_cards";
}

function getStatIcon(statType: "goals" | "assists" | "yellow_cards") {
	switch (statType) {
		case "goals":
			return <Target className="size-5 text-primary" />;
		case "assists":
			return <CircleDot className="size-5 text-chart-4" />;
		case "yellow_cards":
			return (
				<RectangleHorizontal className="size-5 text-yellow-500 fill-yellow-500" />
			);
	}
}

function getStatColor(statType: "goals" | "assists" | "yellow_cards") {
	switch (statType) {
		case "goals":
			return "bg-primary/10 text-primary border-primary/20";
		case "assists":
			return "bg-chart-4/10 text-chart-4 border-chart-4/20";
		case "yellow_cards":
			return "bg-yellow-500/10 text-yellow-600 border-yellow-500/20";
	}
}

export async function TopScorers({ statType }: TopScorersProps) {
	const t = await getTranslations("TopScorers");
	const players = await getTopPlayers(statType);

	const titles = {
		goals: t("goals"),
		assists: t("assists"),
		yellow_cards: t("cards"),
	};

	return (
		<Card
			className={cn(fadeInUp, "overflow-hidden border-border/60 shadow-sm")}
		>
			<CardHeader className="bg-linear-to-r from-card to-muted/30 pb-4">
				<CardTitle className="text-lg font-semibold tracking-tight flex items-center gap-2.5">
					{getStatIcon(statType)}
					{titles[statType]}
				</CardTitle>
			</CardHeader>
			<CardContent className="pt-2">
				<div className="space-y-1">
					{players.map((p, idx) => (
						<div
							key={p.player.id}
							className={cn(
								"flex items-center gap-3 p-2.5 rounded-xl transition-all duration-200",
								"hover:bg-muted/60 hover:shadow-sm",
								idx === 0 && "bg-primary/5",
							)}
						>
							{/* Position badge */}
							<div
								className={cn(
									"flex items-center justify-center size-8 rounded-full text-xs font-bold shrink-0",
									idx === 0
										? "bg-primary text-primary-foreground shadow-sm shadow-primary/20"
										: idx === 1
											? "bg-muted-foreground/20 text-muted-foreground"
											: idx === 2
												? "bg-chart-4/20 text-chart-4"
												: "bg-muted text-muted-foreground",
								)}
							>
								{p.position}
							</div>

							{/* Avatar */}
							<div className="size-9 rounded-full bg-muted/80 flex items-center justify-center overflow-hidden shrink-0 border border-border/50">
								{p.player.photo_url ? (
									<img
										src={p.player.photo_url}
										alt={p.player.name}
										className="size-full object-cover"
									/>
								) : (
									<span className="text-xs font-bold text-muted-foreground">
										{p.player.name.charAt(0)}
									</span>
								)}
							</div>

							{/* Player info */}
							<div className="flex-1 min-w-0">
								<p className="font-semibold text-sm truncate text-foreground">
									{p.player.name}
								</p>
							</div>

							{/* Value */}
							<div
								className={cn(
									"flex items-center justify-center min-w-[36px] h-7 rounded-lg border text-sm font-bold px-2",
									getStatColor(statType),
								)}
							>
								{p.value}
							</div>
						</div>
					))}
					{players.length === 0 && (
						<div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
							{getStatIcon(statType)}
							<p className="text-sm mt-2 font-medium">{t("noData")}</p>
						</div>
					)}
				</div>
			</CardContent>
		</Card>
	);
}
