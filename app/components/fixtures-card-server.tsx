import { getFixtures } from "@/app/lib/data";
import { FixturesCard } from "./fixtures-card";

export async function FixturesCardServer() {
	const { phase, rounds, defaultRound, fixtures } = await getFixtures();
	return (
		<FixturesCard
			rounds={rounds}
			defaultRound={defaultRound}
			phaseKind={phase?.kind ?? "regular"}
			fixtures={fixtures}
		/>
	);
}
