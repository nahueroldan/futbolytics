import { getTranslations } from "next-intl/server";
import { getFixtures } from "@/app/lib/data";

export async function LiveTicker() {
	const t = await getTranslations("LiveTicker");
	const { fixtures } = await getFixtures();
	const liveFixtures = fixtures.filter((f) => f.status === "live");

	if (liveFixtures.length === 0) return null;

	const tickerItems = [...liveFixtures, ...liveFixtures]; // duplicar para scroll infinito

	return (
		<div className="relative overflow-hidden bg-card border-y border-border py-2">
			<div className="flex items-center gap-3 px-4">
				<span className="flex items-center gap-1.5 text-xs font-bold text-primary shrink-0">
					<span className="relative flex size-2">
						<span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
						<span className="relative inline-flex rounded-full size-2 bg-primary" />
					</span>
					{t("live")}
				</span>
				<div className="flex-1 overflow-hidden">
					<div className="flex gap-8 animate-ticker whitespace-nowrap">
						{tickerItems.map((f, idx) => (
							<div
								// biome-ignore lint/suspicious/noArrayIndexKey: Items are duplicated intentionally for infinite scroll
								key={`${f.id}-${idx}`}
								className="flex items-center gap-2 text-sm"
							>
								<span className="font-medium text-foreground truncate max-w-[120px]">
									{f.home_team.short_code || f.home_team.name}
								</span>
								<span className="font-bold tabular-nums text-primary">
									{f.home_score ?? 0} - {f.away_score ?? 0}
								</span>
								<span className="font-medium text-foreground truncate max-w-[120px]">
									{f.away_team.short_code || f.away_team.name}
								</span>
								<span className="text-xs text-muted-foreground">
									{f.minute}'
								</span>
								<span className="text-border">|</span>
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}
