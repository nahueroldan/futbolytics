import { getFixtures } from "@/app/lib/data";
import { FixturesCard } from "./fixtures-card";

export async function FixturesCardServer() {
	const { rounds, fixtures } = await getFixtures();
	return <FixturesCard rounds={rounds} fixtures={fixtures} />;
}
