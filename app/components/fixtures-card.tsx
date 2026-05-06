import { fadeInUp } from "@/app/lib/animations";
import { getFixtures } from "@/app/lib/data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MatchCard } from "./match-card";

export async function FixturesCard() {
	const { rounds, fixtures } = await getFixtures();

	// Group fixtures by round
	const byRound = new Map<
		number,
		// reason: Supabase join return type is complex
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		any[]
	>();
	for (const f of fixtures) {
		const list = byRound.get(f.round) || [];
		list.push(f);
		byRound.set(f.round, list);
	}

	return (
		<Card className={fadeInUp}>
			<CardHeader>
				<CardTitle className="text-lg">Fixture</CardTitle>
			</CardHeader>
			<CardContent>
				<Tabs defaultValue={String(rounds[rounds.length - 1] || 1)}>
					<TabsList className="w-full overflow-x-auto flex-nowrap">
						{rounds.map((r) => (
							<TabsTrigger key={r} value={String(r)} className="text-xs px-2">
								F{r}
							</TabsTrigger>
						))}
					</TabsList>
					<div className="space-y-2 mt-3 max-h-[400px] overflow-y-auto">
						{rounds.map((r) => (
							<TabsContent key={r} value={String(r)} className="space-y-2">
								{(byRound.get(r) || []).map(
									(
										// reason: fixtures are Supabase query results
										// eslint-disable-next-line @typescript-eslint/no-explicit-any
										f: any,
									) => (
										<MatchCard
											key={f.id}
											homeTeam={f.home_team}
											awayTeam={f.away_team}
											homeScore={f.home_score}
											awayScore={f.away_score}
											status={f.status}
											date={f.match_date}
											minute={f.minute}
										/>
									),
								)}
							</TabsContent>
						))}
					</div>
				</Tabs>
			</CardContent>
		</Card>
	);
}
