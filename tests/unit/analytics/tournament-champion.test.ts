import { describe, expect, it } from "vitest";
import { type BracketMatch, buildBracket } from "@/lib/analytics/bracket";
import { tournamentChampion } from "@/lib/analytics/champion";
import type { TeamRef } from "@/lib/data/types";

const ref = (id: string): TeamRef => ({
	id,
	slug: id,
	name: id.toUpperCase(),
	shortCode: null,
});

type M = BracketMatch & { home: TeamRef; away: TeamRef };

let n = 0;
function m(
	round: number,
	home: string,
	away: string,
	score?: [number, number],
	extra: Partial<M> = {},
): M {
	n++;
	return {
		id: `m${n}`,
		date: `2026-11-${String(10 + n).padStart(2, "0")}T20:00:00.000Z`,
		status: score ? "finished" : "scheduled",
		homeId: home,
		awayId: away,
		home: ref(home),
		away: ref(away),
		homeScore: score ? score[0] : null,
		awayScore: score ? score[1] : null,
		round,
		...extra,
	};
}

const semis = () => [m(3, "a", "b", [1, 0]), m(3, "c", "d", [2, 1])];

describe("tournamentChampion", () => {
	it("final decidida por goles: el ganador, con el marcador y sin penales", () => {
		const c = tournamentChampion(
			buildBracket([...semis(), m(4, "a", "c", [2, 1])]),
		);
		expect(c?.team.slug).toBe("a");
		expect(c?.rival.slug).toBe("c");
		expect(c).toMatchObject({ goalsFor: 2, goalsAgainst: 1, penalties: null });
	});

	it("gana el visitante: los goles y el rival se dan desde el campeon", () => {
		const c = tournamentChampion(
			buildBracket([...semis(), m(4, "a", "c", [0, 3])]),
		);
		expect(c?.team.slug).toBe("c");
		expect(c?.rival.slug).toBe("a");
		expect(c).toMatchObject({ goalsFor: 3, goalsAgainst: 0 });
	});

	it("final empatada y definida por penales: campeon con la tanda", () => {
		const c = tournamentChampion(
			buildBracket([
				...semis(),
				m(4, "a", "c", [1, 1], { homePenalties: 3, awayPenalties: 5 }),
			]),
		);
		expect(c?.team.slug).toBe("c");
		expect(c).toMatchObject({
			goalsFor: 1,
			goalsAgainst: 1,
			penalties: { for: 5, against: 3 },
		});
	});

	it("final empatada sin tanda guardada: no se corona a nadie", () => {
		expect(
			tournamentChampion(buildBracket([...semis(), m(4, "a", "c", [2, 2])])),
		).toBeNull();
	});

	it("final con penales empatados (dato incompleto): null", () => {
		expect(
			tournamentChampion(
				buildBracket([
					...semis(),
					m(4, "a", "c", [0, 0], { homePenalties: 4, awayPenalties: 4 }),
				]),
			),
		).toBeNull();
	});

	it("final programada (sin jugar): null", () => {
		expect(
			tournamentChampion(buildBracket([...semis(), m(4, "a", "c")])),
		).toBeNull();
	});

	it("final en juego (no finished): null", () => {
		expect(
			tournamentChampion(
				buildBracket([...semis(), m(4, "a", "c", [1, 0], { status: "live" })]),
			),
		).toBeNull();
	});

	it("sin final cargada (solo semifinales): null", () => {
		expect(tournamentChampion(buildBracket(semis()))).toBeNull();
	});

	it("torneo sin partidos de playoffs: null", () => {
		expect(tournamentChampion(buildBracket<M>([]))).toBeNull();
	});

	it("final de ida y vuelta: el global define al campeon", () => {
		const legs = [
			m(4, "a", "c", [0, 1], { tieKey: "f", leg: 1 }),
			m(4, "c", "a", [1, 3], { tieKey: "f", leg: 2 }),
		];
		const c = tournamentChampion(buildBracket([...semis(), ...legs]));
		expect(c?.team.slug).toBe("a");
		expect(c).toMatchObject({ goalsFor: 3, goalsAgainst: 2, penalties: null });
	});

	it("final de ida y vuelta con una pierna sin jugar: null", () => {
		const legs = [
			m(4, "a", "c", [0, 1], { tieKey: "f", leg: 1 }),
			m(4, "c", "a", undefined, { tieKey: "f", leg: 2 }),
		];
		expect(tournamentChampion(buildBracket([...semis(), ...legs]))).toBeNull();
	});
});
