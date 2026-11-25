import { FixturesCardServer } from "@/app/components/fixtures-card-server";
import { Footer } from "@/app/components/footer";
import { Header } from "@/app/components/header";
import { LiveTicker } from "@/app/components/live-ticker";
import { MobileNav } from "@/app/components/mobile-nav";
import { Sidebar } from "@/app/components/sidebar";
import { StandingsCard } from "@/app/components/standings-card";
import { StatsOverview } from "@/app/components/stats-overview";
import { TopScorers } from "@/app/components/top-scorers";
import { getAllLeagues, getLeader } from "@/app/lib/data";
import { routing } from "@/lib/i18n";

export const dynamic = "force-static";

export function generateStaticParams() {
	return routing.locales.map((locale) => ({ locale }));
}

export default async function DashboardPage() {
	const [leader, leagues] = await Promise.all([getLeader(), getAllLeagues()]);

	return (
		<>
			<MobileNav leagues={leagues} />
			<div className="flex h-screen bg-background pt-14 lg:pt-0">
				<Sidebar leagues={leagues} />
				<main className="flex-1 flex flex-col overflow-hidden">
					<Header />
					<LiveTicker />
					<div className="flex-1 overflow-y-auto p-4 lg:p-6">
						<div className="max-w-7xl mx-auto space-y-6">
							<StatsOverview leader={leader} />
							<div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
								<div className="lg:col-span-2">
									<StandingsCard />
								</div>
								<div className="lg:col-span-1">
									<FixturesCardServer />
								</div>
							</div>
							<div>
								<TopScorers statType="goals" />
							</div>
							<Footer />
						</div>
					</div>
				</main>
			</div>
		</>
	);
}
