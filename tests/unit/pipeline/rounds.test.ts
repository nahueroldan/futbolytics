import { describe, expect, it } from "vitest";
import { checkSnapshotInvariants } from "../../../scripts/pipeline/invariants";
import { deriveRegularRounds } from "../../../scripts/pipeline/sources/espn";
import type {
	NormalizedFixture,
	SourceSnapshot,
} from "../../../scripts/pipeline/sources/types";

const TEAMS = 30;
const ROUNDS = 16;

/** Fixture de zonas sin fecha asignada (round provisorio 1). */
const fx = (
	id: string,
	home: number,
	away: number,
	day: number,
	minute = 0,
): NormalizedFixture => ({
	externalId: id,
	homeTeamExtId: String(home),
	awayTeamExtId: String(away),
	kickoffUtc: new Date(Date.UTC(2026, 0, 20 + day, 18, minute)).toISOString(),
	round: 1,
	phaseHint: "apertura",
	status: "finished",
	homeScore: 1,
	awayScore: 0,
});

/**
 * Las primeras 16 fechas de un round-robin de 30 equipos (metodo del circulo):
 * 15 partidos por fecha, cada equipo juega en todas. `day` = dia de la fecha.
 */
function schedule(): Array<{ f: NormalizedFixture; round: number }> {
	const out: Array<{ f: NormalizedFixture; round: number }> = [];
	for (let r = 0; r < ROUNDS; r++) {
		const ring = Array.from(
			{ length: TEAMS - 1 },
			(_, i) => (i + r) % (TEAMS - 1),
		);
		const pairs: Array<[number, number]> = [[TEAMS - 1, ring[0]]];
		for (let i = 1; i <= (TEAMS - 2) / 2; i++)
			pairs.push([ring[i], ring[TEAMS - 1 - i]]);
		for (const [i, [h, a]] of pairs.entries())
			out.push({ f: fx(`r${r}-${i}`, h, a, r * 7, i), round: r + 1 });
	}
	return out;
}

const snapshot = (fixtures: NormalizedFixture[]): SourceSnapshot => ({
	source: "espn",
	fetchedAt: "2026-11-25T12:00:00.000Z",
	fixtures,
	standings: [],
	relegation: [],
	warnings: [],
	raw: [],
});

const countByRound = (fixtures: NormalizedFixture[]) => {
	const m = new Map<number, number>();
	for (const f of fixtures) m.set(f.round, (m.get(f.round) ?? 0) + 1);
	return m;
};

/** Derivacion vieja (la del bug): abre una fecha nueva cuando un equipo ya jugo en la actual. */
function oldDerive(fixtures: NormalizedFixture[]): void {
	const list = [...fixtures].sort((a, b) =>
		a.kickoffUtc.localeCompare(b.kickoffUtc),
	);
	let round = 1;
	let seen = new Set<string>();
	for (const f of list) {
		if (seen.has(f.homeTeamExtId) || seen.has(f.awayTeamExtId)) {
			round++;
			seen = new Set();
		}
		seen.add(f.homeTeamExtId);
		seen.add(f.awayTeamExtId);
		f.round = round;
	}
}

describe("deriveRegularRounds", () => {
	it("calendario ordenado: 16 fechas de 15 partidos, cada equipo una vez por fecha", () => {
		const fixtures = schedule().map((s) => s.f);
		deriveRegularRounds(fixtures);
		const counts = countByRound(fixtures);
		expect([...counts.keys()].sort((a, b) => a - b)).toEqual(
			Array.from({ length: ROUNDS }, (_, i) => i + 1),
		);
		for (const n of counts.values()) expect(n).toBe(15);
		expect(checkSnapshotInvariants(snapshot(fixtures)).errors).toEqual([]);
	});

	it("respeta la fecha original aunque los partidos de una fecha se jueguen en cualquier orden", () => {
		const items = schedule();
		// Dentro de cada fecha los horarios se mezclan (viernes a lunes).
		items.forEach(({ f }, i) => {
			f.kickoffUtc = new Date(
				Date.parse(f.kickoffUtc) + ((i * 7919) % 4) * 86_400_000,
			).toISOString();
		});
		const fixtures = items.map((s) => s.f);
		deriveRegularRounds(fixtures);
		for (const { f, round } of items) expect(f.round).toBe(round);
	});

	it("no depende del orden de entrada (orden cronologico estable)", () => {
		const a = schedule().map((s) => s.f);
		const b = [...a].reverse().map((f) => ({ ...f }));
		deriveRegularRounds(a);
		deriveRegularRounds(b);
		const byId = new Map(a.map((f) => [f.externalId, f.round]));
		for (const f of b) expect(f.round).toBe(byId.get(f.externalId));
	});

	it("un partido de zonas de playoffs (con _stage) conserva su ronda", () => {
		const f = { ...fx("po", 1, 2, 0), round: 3, _stage: 3 as number | null };
		deriveRegularRounds([f]);
		expect(f.round).toBe(3);
	});

	it("las fases se derivan por separado", () => {
		const a = fx("a", 1, 2, 0);
		const b = { ...fx("b", 1, 2, 10), phaseHint: "clausura" };
		deriveRegularRounds([a, b]);
		expect([a.round, b.round]).toEqual([1, 1]);
	});
});

describe("invariante de fechas: falla con datos mal derivados", () => {
	it("la derivacion vieja con un partido postergado rompe el invariante; la nueva no", () => {
		const items = schedule();
		// Un partido de la fecha 2 se juega despues de la ultima fecha.
		const deferred = items.find((s) => s.round === 2)?.f as NormalizedFixture;
		deferred.kickoffUtc = new Date(Date.UTC(2026, 6, 1, 18)).toISOString();

		const oldWay = items.map((s) => ({ ...s.f }));
		oldDerive(oldWay);
		const oldErrors = checkSnapshotInvariants(snapshot(oldWay)).errors.join(
			"\n",
		);
		expect(oldErrors).toMatch(/fechas|partidos/);

		const newWay = items.map((s) => ({ ...s.f }));
		deriveRegularRounds(newWay);
		expect(Math.max(...newWay.map((f) => f.round))).toBeLessThanOrEqual(ROUNDS);
		for (const n of countByRound(newWay).values())
			expect(n).toBeLessThanOrEqual(15);
	});

	it("una fecha 17 es error", () => {
		const fixtures = schedule().map((s) => s.f);
		deriveRegularRounds(fixtures);
		fixtures[0].round = 17;
		const errors = checkSnapshotInvariants(snapshot(fixtures)).errors.join(
			"\n",
		);
		expect(errors).toContain("17 fechas");
	});

	it("una fecha con mas de 15 partidos es error", () => {
		const fixtures = schedule().map((s) => s.f);
		deriveRegularRounds(fixtures);
		const moved = fixtures.find((f) => f.round === 4) as NormalizedFixture;
		moved.round = 3;
		const errors = checkSnapshotInvariants(snapshot(fixtures)).errors.join(
			"\n",
		);
		expect(errors).toMatch(/fecha 3: 16 partidos \(maximo 15\)/);
	});

	it("fase completa con una fecha de 14 partidos es error", () => {
		const fixtures = schedule().map((s) => s.f);
		deriveRegularRounds(fixtures);
		// Un partido de la fecha 5 pasa a una fecha donde ya juega uno de sus equipos
		// es otro error; aca se mueve a una fecha nueva ficticia ya existente (16) sin
		// superar 15: se intercambia con uno de la fecha 16.
		const a = fixtures.find((f) => f.round === 5) as NormalizedFixture;
		const b = fixtures.find((f) => f.round === 16) as NormalizedFixture;
		a.round = 16;
		b.round = 16;
		const errors = checkSnapshotInvariants(snapshot(fixtures)).errors.join(
			"\n",
		);
		expect(errors).toMatch(/fecha 5: 14 partidos/);
		expect(errors).toMatch(/fecha 16: 16 partidos/);
	});

	it("una fase incompleta (en curso) con fechas parciales no es error", () => {
		const fixtures = schedule()
			.map((s) => s.f)
			.filter((_, i) => i < 15 * 3 + 9);
		deriveRegularRounds(fixtures);
		const errors = checkSnapshotInvariants(snapshot(fixtures)).errors.filter(
			(e) => /fecha \d+: \d+ partidos/.test(e),
		);
		expect(errors).toEqual([]);
	});
});
