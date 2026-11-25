import { describe, expect, it } from "vitest";
import { buildTeamSummaries } from "@/lib/analytics/summaries";
import type { Match, StandingRow, TeamRef } from "@/lib/data/types";

const A: TeamRef = { id: "1", name: "Alfa", slug: "alfa", shortCode: "ALF" };
const B: TeamRef = { id: "2", name: "Beta", slug: "beta", shortCode: null };

const m = (
	id: string,
	date: string,
	status: Match["status"],
	home: TeamRef,
	away: TeamRef,
	hs: number | null,
	as: number | null,
): Match => ({
	id,
	date,
	status,
	homeId: home.id,
	awayId: away.id,
	homeScore: hs,
	awayScore: as,
	round: 1,
	phaseSlug: "apertura",
	phaseKind: "regular",
	home,
	away,
});

const row = (
	team: TeamRef,
	position: number,
	group: string | null,
): StandingRow => ({
	position,
	team,
	points: 10 - position,
	played: 3,
	won: 0,
	drawn: 0,
	lost: 0,
	goalsFor: 0,
	goalsAgainst: 0,
	goalDifference: 0,
	group,
	form: [],
	tieUnresolved: false,
});

describe("buildTeamSummaries", () => {
	const matches = [
		m("a", "2026-01-01T20:00:00Z", "finished", A, B, 2, 0),
		m("b", "2026-02-01T20:00:00Z", "scheduled", B, A, null, null),
		m("c", "2026-03-01T20:00:00Z", "scheduled", A, B, null, null),
	];
	const out = buildTeamSummaries(
		[A, B],
		[row(A, 1, "A"), row(B, 2, "A")],
		[row(A, 3, null)],
		matches,
	);

	it("un resumen por slug con posiciones", () => {
		expect(Object.keys(out)).toEqual(["alfa", "beta"]);
		expect(out.alfa.zone).toEqual({ group: "A", position: 1, points: 9 });
		expect(out.alfa.annual).toEqual({ position: 3, points: 7 });
		expect(out.beta.annual).toBeNull();
	});
	it("forma y proximo partido (el mas cercano sin jugar)", () => {
		expect(out.alfa.form).toEqual(["W"]);
		expect(out.beta.form).toEqual(["L"]);
		expect(out.alfa.next).toMatchObject({
			home: false,
			rival: "Beta",
			rivalSlug: "beta",
		});
		expect(out.beta.next).toMatchObject({ home: true, rival: "Alfa" });
	});
});
