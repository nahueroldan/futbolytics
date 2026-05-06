import { getTranslations } from "next-intl/server";
import { fadeInUp } from "@/app/lib/animations";
import { getFixtures } from "@/app/lib/data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { MatchCard } from "./match-card";

export async function FixturesCard() {
	const t = await getTranslations("Fixtures");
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
		<Card
			className={cn(fadeInUp, "overflow-hidden border-border/60 shadow-sm")}
		>
			<CardHeader className="bg-linear-to-r from-card to-muted/30 pb-4">
				<CardTitle className="text-lg font-semibold tracking-tight">
					{t("title")}
				</CardTitle>
			</CardHeader>
			<CardContent className="pt-4">
				<Tabs defaultValue={String(rounds[rounds.length - 1] || 1)}>
					<TabsList className="w-full bg-muted/60 p-1 rounded-lg overflow-x-auto flex-nowrap h-auto">
						{rounds.map((r) => (
							<TabsTrigger
								key={r}
								value={String(r)}
								className="text-xs font-medium rounded-md px-2.5 py-1.5 data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground transition-all"
							>
								{t("round")}
								{r}
							</TabsTrigger>
						))}
					</TabsList>
					<div className="space-y-2.5 mt-4 max-h-[420px] overflow-y-auto pr-1">
						{rounds.map((r) => (
							<TabsContent
								key={r}
								value={String(r)}
								className="space-y-2.5 data-[state=inactive]:hidden"
							>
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
