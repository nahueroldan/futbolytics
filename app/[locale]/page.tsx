import { FixturesCard } from "@/app/components/fixtures-card";
import { Header } from "@/app/components/header";
import { Sidebar } from "@/app/components/sidebar";
import { StandingsCard } from "@/app/components/standings-card";
import { TopScorers } from "@/app/components/top-scorers";

export default async function DashboardPage() {
	return (
		<div className="flex h-screen bg-[var(--background)]">
			<Sidebar activeLeague="liga-profesional" />
			<main className="flex-1 flex flex-col overflow-hidden">
				<Header />
				<div className="flex-1 overflow-y-auto p-4 lg:p-6">
					<div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 max-w-7xl mx-auto">
						<StandingsCard />
						<FixturesCard />
						<div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4">
							<TopScorers statType="goals" />
							<TopScorers statType="assists" />
							<TopScorers statType="yellow_cards" />
						</div>
					</div>
				</div>
			</main>
		</div>
	);
}
