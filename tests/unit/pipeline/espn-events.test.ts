import { describe, expect, it } from "vitest";
import {
	normalizeMatchEvents,
	normalizeScoreboard,
	parseClock,
} from "../../../scripts/pipeline/sources/espn";
import { espnScoreboardSchema } from "../../../scripts/pipeline/sources/espn.schema";
import { loadFixture } from "./helpers";

// Captura real recortada del scoreboard de ESPN (con `details[]`).
const fixtures = (warnings: string[] = []) =>
	normalizeScoreboard(
		espnScoreboardSchema.parse(
			loadFixture("espn-scoreboard-details-2026.json"),
		),
		warnings,
	);
const byId = (id: string) => {
	const f = fixtures().find((x) => x.externalId === id);
	if (!f) throw new Error(`falta ${id}`);
	return f;
};

describe("espn: goles y tarjetas de details[]", () => {
	it("Boca 2-0 Independiente Rivadavia: penal de Paredes (#5) y gol de Merentiel (#16)", () => {
		const f = byId("401933757");
		const goals = (f.events ?? []).filter(
			(e) => e.type === "goal" || e.type === "penalty_goal",
		);
		expect(goals).toMatchObject([
			{
				type: "penalty_goal",
				teamExtId: "5",
				minute: 18,
				minuteExtra: null,
				playerName: "Leandro Paredes",
				jersey: 5,
			},
			{
				type: "goal",
				teamExtId: "5",
				minute: 53,
				playerName: "Miguel Merentiel",
				jersey: 16,
			},
		]);
		// 2 goles + 6 amarillas = 8 jugadas, en orden cronologico y con clave unica.
		expect(f.events).toHaveLength(8);
		const keys = (f.events ?? []).map((e) => e.externalId);
		expect(new Set(keys).size).toBe(8);
		expect(f.events?.map((e) => e.seq)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		const order = (f.events ?? []).map(
			(e) => e.minute * 100 + (e.minuteExtra ?? 0),
		);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});

	it("los goles por equipo coinciden con el marcador (incluye gol en contra)", () => {
		const f = byId("762784"); // local 17 (1) - visitante 4 (2)
		const own = f.events?.find((e) => e.type === "own_goal");
		// El gol en contra se acredita al equipo que suma (4) y el autor es del otro.
		expect(own).toMatchObject({
			teamExtId: "4",
			minute: 88,
			playerName: "Facundo Mallo",
			jersey: 15,
		});
		const goalsOf = (team: string) =>
			(f.events ?? []).filter(
				(e) =>
					e.teamExtId === team &&
					["goal", "penalty_goal", "own_goal"].includes(e.type),
			).length;
		expect([goalsOf(f.homeTeamExtId), goalsOf(f.awayTeamExtId)]).toEqual([
			f.homeScore,
			f.awayScore,
		]);
	});

	it("minuto con adicional (45'+3') y tarjetas amarilla y roja", () => {
		const f = byId("762784");
		expect(f.events?.find((e) => e.type === "penalty_goal")).toMatchObject({
			minute: 45,
			minuteExtra: 3,
			playerName: "Ángel Di María",
			jersey: 11,
		});
		const red = f.events?.find((e) => e.type === "red_card");
		expect(red).toMatchObject({ teamExtId: "4", minute: 55 });
		const g = byId("762776");
		expect(g.events?.filter((e) => e.type === "yellow_card")).toHaveLength(7);
		expect(g.events?.at(-1)).toMatchObject({ minute: 90, minuteExtra: 4 });
	});

	it("sin atleta informado: el evento queda sin nombre ni dorsal (no se inventa)", () => {
		const red = byId("762784").events?.find((e) => e.type === "red_card");
		expect(red?.playerName).toBeNull();
		expect(red?.jersey).toBeNull();
	});

	it("la tanda de penales no genera eventos", () => {
		const f = byId("401871430");
		const raw = loadFixture<{
			events: Array<{
				id: string;
				competitions: Array<{ details: Array<{ shootout: boolean }> }>;
			}>;
		}>("espn-scoreboard-details-2026.json").events.find(
			(e) => e.id === "401871430",
		);
		const shootout = raw?.competitions[0].details.filter((d) => d.shootout);
		expect(shootout?.length).toBeGreaterThan(0);
		expect(f.events?.length).toBe(
			(raw?.competitions[0].details.length ?? 0) - (shootout?.length ?? 0),
		);
	});

	it("0-0 real con `details: []`: detalle presente y vacio; programado: null", () => {
		const zero = byId("762804");
		expect(zero).toMatchObject({
			status: "finished",
			homeScore: 0,
			awayScore: 0,
		});
		expect(zero.events).toEqual([]);
		expect(byId("401936413").events).toBeNull();
	});

	it("sin la clave `details` el partido queda con events null (no se borra lo guardado)", () => {
		const raw = loadFixture<{
			events: Array<{
				id: string;
				competitions: Array<{ details?: unknown }>;
			}>;
		}>("espn-scoreboard-details-2026.json");
		for (const e of raw.events) delete e.competitions[0].details;
		const fx = normalizeScoreboard(espnScoreboardSchema.parse(raw), []);
		const f = fx.find((x) => x.externalId === "401933757");
		expect(f?.status).toBe("finished");
		expect(f?.events).toBeNull();
	});

	it("`details: []` es un detalle presente y vacio", () => {
		expect(normalizeMatchEvents("1", [], [])).toEqual([]);
		expect(normalizeMatchEvents("1", undefined, [])).toBeNull();
	});

	it("una jugada rara se omite con warning sin romper el resto", () => {
		const warnings: string[] = [];
		const out = normalizeMatchEvents(
			"9",
			[
				{ nope: true },
				{
					type: { id: "70", text: "Goal" },
					clock: { value: 600, displayValue: "10'" },
					team: { id: "1" },
					scoringPlay: true,
				},
				{
					type: { id: "94", text: "Yellow Card" },
					team: { id: "1" },
					yellowCard: true,
				},
			],
			warnings,
		);
		expect(out).toHaveLength(1);
		expect(out?.[0]).toMatchObject({ type: "goal", minute: 10, jersey: null });
		expect(warnings).toHaveLength(2);
	});

	it("parseClock", () => {
		expect(parseClock("45'", 2700)).toEqual({ minute: 45, minuteExtra: null });
		expect(parseClock("90'+2'", 5400)).toEqual({ minute: 90, minuteExtra: 2 });
		expect(parseClock(undefined, 1053)).toEqual({
			minute: 17,
			minuteExtra: null,
		});
		expect(parseClock("raro", undefined)).toBeNull();
	});
});
