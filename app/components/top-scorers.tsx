import { fadeInUp } from "@/app/lib/animations";
import { getTopPlayers } from "@/app/lib/data";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export async function TopScorers({
	statType,
}: {
	statType: "goals" | "assists" | "yellow_cards";
}) {
	const players = await getTopPlayers(statType);
	const titles = {
		goals: "Goleadores",
		assists: "Asistencias",
		yellow_cards: "Tarjetas",
	};

	return (
		<Card className={fadeInUp}>
			<CardHeader>
				<CardTitle className="text-lg flex items-center gap-2">
					{titles[statType]}
					{statType === "goals" && "⚽"}
					{statType === "assists" && "🎯"}
					{statType === "yellow_cards" && "🟨"}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<div className="space-y-2">
					{players.map((p) => (
						<div
							key={p.player.id}
							className="flex items-center justify-between p-2 rounded-lg hover:bg-[var(--muted)]/50"
						>
							<div className="flex items-center gap-3">
								<span className="text-sm font-bold text-[var(--muted-foreground)] w-6">
									{p.position}
								</span>
								<span className="font-medium text-sm">{p.player.name}</span>
							</div>
							<Badge variant="default">{p.value}</Badge>
						</div>
					))}
					{players.length === 0 && (
						<p className="text-sm text-[var(--muted-foreground)] text-center py-4">
							Sin datos
						</p>
					)}
				</div>
			</CardContent>
		</Card>
	);
}
