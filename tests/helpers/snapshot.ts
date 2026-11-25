import type {
	NormalizedFixture,
	NormalizedStanding,
	SourceName,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import { loadTeamMappings } from "../../scripts/seed-mappings";

/**
 * Snapshot sintetico completo de la fase `apertura`: 30 equipos (los de
 * db/seeds/team_mappings.json), una fecha con 15 partidos, todos finished, y
 * standings de 2 zonas de 15 coherentes con los resultados.
 */
export function fullSnapshot(source: SourceName = "espn"): SourceSnapshot {
	const ids = loadTeamMappings().teams.map((t) =>
		source === "espn" ? t.espnId : `pm-${t.slug}`,
	);
	const fixtures: NormalizedFixture[] = [];
	const standings: NormalizedStanding[] = [];
	for (let i = 0; i < 15; i++) {
		const home = ids[i * 2];
		const away = ids[i * 2 + 1];
		const homeScore = i % 3 === 0 ? 0 : 2;
		const awayScore = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2;
		fixtures.push({
			externalId: `${source}-fx-${i}`,
			homeTeamExtId: home,
			awayTeamExtId: away,
			kickoffUtc: new Date(Date.UTC(2026, 0, 20, 18, i)).toISOString(),
			round: 1,
			phaseHint: "apertura",
			status: "finished",
			homeScore,
			awayScore,
		});
		const pts = (gf: number, ga: number) => (gf > ga ? 3 : gf === ga ? 1 : 0);
		for (const [team, gf, ga, n] of [
			[home, homeScore, awayScore, i * 2],
			[away, awayScore, homeScore, i * 2 + 1],
		] as const) {
			standings.push({
				phaseHint: "apertura",
				group: n < 15 ? "A" : "B",
				teamExtId: team,
				position: null,
				played: 1,
				points: pts(gf, ga),
				won: null,
				drawn: null,
				lost: null,
				goalsFor: gf,
				goalsAgainst: ga,
			});
		}
	}
	return {
		source,
		fetchedAt: "2026-11-25T12:00:00.000Z",
		fixtures,
		standings,
		relegation: [],
		warnings: [],
		raw: [{ synthetic: true, source }],
	};
}
