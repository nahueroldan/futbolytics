import { describe, expect, it } from "vitest";
import {
	dedupeFixtures,
	normalizeScoreboard,
	tieKeyOf,
} from "../../../scripts/pipeline/sources/espn";
import { espnScoreboardSchema } from "../../../scripts/pipeline/sources/espn.schema";
import type {
	DiscardedDuplicate,
	NormalizedFixture,
} from "../../../scripts/pipeline/sources/types";
import { loadFixture } from "./helpers";

const board = () =>
	espnScoreboardSchema.parse(
		loadFixture("espn-scoreboard-penales-duplicado.json"),
	);

describe("espn: penales", () => {
	it("mapea shootoutScore a home/away_penalties (captura real)", () => {
		const f = normalizeScoreboard(board(), []).find(
			(x) => x.externalId === "401871430",
		);
		expect(f).toMatchObject({
			status: "finished",
			homeScore: 2,
			awayScore: 2,
			homePenalties: 4,
			awayPenalties: 3,
		});
	});

	it("sin shootoutScore los penales son null y no hay leg ni tieKey", () => {
		const f = normalizeScoreboard(board(), []).find(
			(x) => x.externalId === "401871437",
		);
		expect(f?.homePenalties).toBeNull();
		expect(f?.awayPenalties).toBeNull();
		expect(f?.leg).toBeNull();
		expect(f?.tieKey).toBeNull();
	});

	it("penales de un solo equipo se omiten con warning", () => {
		const data = board();
		delete (
			data.events[0].competitions[0].competitors[1] as {
				shootoutScore?: number;
			}
		).shootoutScore;
		const warnings: string[] = [];
		const f = normalizeScoreboard(data, warnings).find(
			(x) => x.externalId === "401871430",
		);
		expect(f?.homePenalties).toBeNull();
		expect(warnings.some((w) => w.includes("penales de un solo equipo"))).toBe(
			true,
		);
	});
});

describe("espn: ida y vuelta", () => {
	const withLeg = (id: string, leg: number | undefined, swap: boolean) => {
		const data = board();
		const ev = data.events[1];
		const c = ev.competitions[0];
		(ev as { id: string }).id = id;
		if (swap) c.competitors.reverse();
		if (leg !== undefined)
			(c as { leg?: unknown }).leg = { value: leg, displayValue: `Leg ${leg}` };
		data.events = [ev];
		return normalizeScoreboard(data, [])[0];
	};

	it("leg 1/2 y tieKey estable entre ida y vuelta (localia invertida)", () => {
		const ida = withLeg("a", 1, false);
		const vuelta = withLeg("b", 2, true);
		expect(ida.leg).toBe(1);
		expect(vuelta.leg).toBe(2);
		expect(ida.tieKey).toBeTruthy();
		expect(ida.tieKey).toBe(vuelta.tieKey);
		expect(ida.tieKey).toBe(tieKeyOf("apertura-playoffs", "5", "10"));
	});

	it("tieKey no depende del orden de los ids", () => {
		expect(tieKeyOf("p", "9", "10")).toBe(tieKeyOf("p", "10", "9"));
	});

	it("leg desconocido se omite con warning", () => {
		const data = board();
		(data.events[1].competitions[0] as { leg?: unknown }).leg = { value: 3 };
		const warnings: string[] = [];
		const f = normalizeScoreboard(data, warnings).find(
			(x) => x.externalId === "401871437",
		);
		expect(f?.leg).toBeNull();
		expect(warnings.some((w) => w.includes("leg desconocido"))).toBe(true);
	});
});

describe("espn: duplicados postergados", () => {
	it("conserva el partido jugado y descarta el postergado (captura)", () => {
		const duplicates: DiscardedDuplicate[] = [];
		const warnings: string[] = [];
		const fixtures = normalizeScoreboard(
			board(),
			warnings,
			undefined,
			duplicates,
		);
		expect(fixtures.map((f) => f.externalId).sort()).toEqual([
			"401871430",
			"401871437",
		]);
		const kept = fixtures.find((f) => f.externalId === "401871437");
		expect(kept).toMatchObject({
			status: "finished",
			homeScore: 2,
			awayScore: 3,
		});
		expect(duplicates).toEqual([
			{
				phaseHint: "apertura-playoffs",
				homeTeamExtId: "5",
				awayTeamExtId: "10",
				kept: { externalId: "401871437", status: "finished" },
				discarded: { externalId: "401871999", status: "postponed" },
			},
		]);
		expect(warnings.some((w) => w.includes("duplicado"))).toBe(true);
	});

	const fx = (
		externalId: string,
		status: NormalizedFixture["status"],
		kickoffUtc = "2026-05-10T18:00:00.000Z",
	): NormalizedFixture => ({
		externalId,
		homeTeamExtId: "1",
		awayTeamExtId: "2",
		kickoffUtc,
		round: 1,
		phaseHint: "apertura",
		status,
		homeScore: status === "finished" ? 1 : null,
		awayScore: status === "finished" ? 0 : null,
	});

	it("prioridad finished > live > scheduled > postponed, en cualquier orden", () => {
		const order: NormalizedFixture["status"][] = [
			"postponed",
			"scheduled",
			"live",
			"finished",
		];
		for (let i = 0; i < order.length; i++) {
			const list = order.map((s, j) => fx(`id${j}`, s));
			const rotated = [...list.slice(i), ...list.slice(0, i)];
			const dups: DiscardedDuplicate[] = [];
			const out = dedupeFixtures(rotated, dups);
			expect(out.map((f) => f.status)).toEqual(["finished"]);
			expect(dups).toHaveLength(3);
		}
	});

	it("a igual estado se queda el de kickoff mas tardio", () => {
		const out = dedupeFixtures(
			[
				fx("old", "scheduled", "2026-05-01T18:00:00.000Z"),
				fx("new", "scheduled", "2026-05-20T18:00:00.000Z"),
			],
			[],
		);
		expect(out.map((f) => f.externalId)).toEqual(["new"]);
	});

	it("no toca partidos distintos ni la localia invertida", () => {
		const a = fx("a", "finished");
		const b = {
			...fx("b", "finished"),
			homeTeamExtId: "2",
			awayTeamExtId: "1",
		};
		const dups: DiscardedDuplicate[] = [];
		expect(dedupeFixtures([a, b], dups)).toHaveLength(2);
		expect(dups).toHaveLength(0);
	});
});
