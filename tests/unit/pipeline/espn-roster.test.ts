import { describe, expect, it } from "vitest";
import { HttpClient } from "../../../scripts/pipeline/lib/http";
import {
	checkRosterInvariants,
	DEFAULT_ROSTER_LIMITS,
} from "../../../scripts/pipeline/roster-invariants";
import {
	fetchRoster,
	normalizeRoster,
	type RosterPlayer,
	type RosterSnapshot,
	rosterUrl,
} from "../../../scripts/pipeline/sources/espn-roster";
import { espnRosterAthleteSchema } from "../../../scripts/pipeline/sources/espn-roster.schema";
import { SourceError } from "../../../scripts/pipeline/sources/types";
import { loadFixture } from "./helpers";

const NOW = new Date("2026-12-04T12:00:00Z");
const boca = () => loadFixture("espn-roster-boca.json");
const bordes = () =>
	loadFixture<{ athletes: Record<string, unknown>[] }>(
		"espn-roster-casos-borde.json",
	);

describe("schema del roster de ESPN", () => {
	it("solo exige id y fullName; el resto es opcional", () => {
		const a = espnRosterAthleteSchema.parse({ id: 7, fullName: "Ana Lopez" });
		expect(a.id).toBe("7");
		expect(a.jersey).toBeUndefined();
		expect(a.height).toBeUndefined();
	});
	it("sin id o sin nombre es invalido", () => {
		expect(espnRosterAthleteSchema.safeParse({ fullName: "X" }).success).toBe(
			false,
		);
		expect(espnRosterAthleteSchema.safeParse({ id: "1" }).success).toBe(false);
		expect(
			espnRosterAthleteSchema.safeParse({ id: "1", fullName: " " }).success,
		).toBe(false);
	});
});

describe("normalizeRoster (plantel real de Boca)", () => {
	const snap = normalizeRoster(boca(), "5", NOW);
	const garcia = snap.players.find((p) => p.externalId === "145617");

	it("trae el plantel completo y el id de equipo de la respuesta", () => {
		expect(snap.players).toHaveLength(47);
		expect(snap.payloadTeamExtId).toBe("5");
		expect(new Set(snap.players.map((p) => p.externalId)).size).toBe(47);
	});
	it("normaliza unidades, dorsal, posicion y nacionalidad", () => {
		expect(garcia).toEqual({
			externalId: "145617",
			name: "Javier García",
			shortName: "J. García",
			dateOfBirth: "1987-01-29",
			country: { code: "AR", name: "Argentina" },
			heightCm: 183,
			weightKg: 74,
			shirtNumber: 30,
			position: "GK",
		});
	});
	it("pasa los invariantes del plantel real", () => {
		expect(checkRosterInvariants(snap).errors).toEqual([]);
	});
});

describe("normalizeRoster con campos faltantes (casos reales)", () => {
	const players = normalizeRoster(
		{ team: { id: "999" }, athletes: bordes().athletes },
		"999",
		NOW,
	).players;
	const byId = (id: string) =>
		players.find((p) => p.externalId === id) as RosterPlayer;

	it("sin dorsal", () => expect(byId("130029").shirtNumber).toBeNull());
	it("sin altura", () => {
		const p = byId("418039");
		expect(p.heightCm).toBeNull();
		expect(p.weightKg).toBeNull();
	});
	it("sin peso pero con altura", () => {
		const p = byId("273948");
		expect(p.heightCm).toBe(175); // 69 in
		expect(p.weightKg).toBeNull();
	});
	it("sin nacimiento ni nacionalidad", () => {
		const p = byId("3140850");
		expect(p.dateOfBirth).toBeNull();
		expect(p.country).toBeNull();
	});
	it("posicion Unknown (-): sin grupo", () =>
		expect(byId("3145651").position).toBeNull());
	it("paises poco comunes", () => {
		expect(byId("202476").country?.code).toBe("SY");
		expect(byId("410593").country?.code).toBe("XK");
	});
});

describe("normalizeRoster rechaza lo invalido", () => {
	it("respuesta sin athletes", () => {
		expect(() => normalizeRoster({ team: { id: "5" } }, "5", NOW)).toThrow(
			SourceError,
		);
		expect(() => normalizeRoster(null, "5", NOW)).toThrow(SourceError);
	});
	it("un jugador sin id invalida el equipo entero (nunca escritura parcial)", () => {
		const raw = { team: { id: "5" }, athletes: [{ fullName: "Sin Id" }] };
		try {
			normalizeRoster(raw, "5", NOW);
			expect.unreachable();
		} catch (e) {
			expect(e).toBeInstanceOf(SourceError);
			expect((e as SourceError).kind).toBe("schema_error");
			expect((e as SourceError).issues[0]).toContain("athletes[0]");
			expect((e as SourceError).raw).toBe(raw);
		}
	});
});

describe("invariantes del plantel", () => {
	const player = (id: string, position: RosterPlayer["position"] = "MID") =>
		({ externalId: id, position }) as RosterPlayer;
	const snapshot = (
		n: number,
		over: Partial<RosterSnapshot> = {},
	): RosterSnapshot => ({
		teamExtId: "5",
		payloadTeamExtId: "5",
		players: [
			player("0", "GK"),
			...Array.from({ length: n - 1 }, (_, i) => player(String(i + 1))),
		],
		...over,
	});

	it("limites por defecto 15..60", () => {
		expect(DEFAULT_ROSTER_LIMITS).toEqual({ minPlayers: 15, maxPlayers: 60 });
		expect(checkRosterInvariants(snapshot(15)).errors).toEqual([]);
		expect(checkRosterInvariants(snapshot(60)).errors).toEqual([]);
		expect(checkRosterInvariants(snapshot(14)).errors.join()).toContain(
			"minimo 15",
		);
		expect(checkRosterInvariants(snapshot(61)).errors.join()).toContain(
			"maximo 60",
		);
	});
	it("roster vacio es error (no puede pisar lo guardado)", () => {
		expect(
			checkRosterInvariants(snapshot(0, { players: [] })).errors,
		).toHaveLength(1);
	});
	it("ids repetidos", () => {
		const s = snapshot(20);
		s.players[3] = player("7");
		expect(checkRosterInvariants(s).errors.join()).toContain(
			"ids repetidos: 7",
		);
	});
	it("la respuesta debe ser del equipo pedido", () => {
		expect(
			checkRosterInvariants(
				snapshot(20, { payloadTeamExtId: "8" }),
			).errors.join(),
		).toContain("del equipo 8");
		expect(
			checkRosterInvariants(snapshot(20, { payloadTeamExtId: null })).errors,
		).toEqual([]);
	});
	it("sin arqueros es solo advertencia; los limites del perfil se respetan", () => {
		const s = snapshot(20);
		s.players = s.players.map((p) => ({ ...p, position: "MID" as const }));
		const r = checkRosterInvariants(s, { minPlayers: 10, maxPlayers: 25 });
		expect(r.errors).toEqual([]);
		expect(r.warnings).toEqual(["sin arqueros"]);
		expect(
			checkRosterInvariants(snapshot(20), { minPlayers: 10, maxPlayers: 18 })
				.errors,
		).toHaveLength(1);
	});
});

describe("fetchRoster", () => {
	it("usa la URL del roster de ESPN, UA honesto y no reintenta ante 429", async () => {
		const calls: { url: string; ua: string }[] = [];
		const http = new HttpClient({
			fetchImpl: (async (url: string, init?: RequestInit) => {
				calls.push({
					url,
					ua: (init?.headers as Record<string, string>)["user-agent"],
				});
				return new Response("x", { status: 429 });
			}) as unknown as typeof fetch,
			sleep: async () => undefined,
			random: () => 0,
			env: {},
		});
		await expect(fetchRoster(http, "arg.1", "5")).rejects.toMatchObject({
			status: 429,
		});
		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe(rosterUrl("arg.1", "5"));
		expect(calls[0].url).toBe(
			"https://site.api.espn.com/apis/site/v2/sports/soccer/arg.1/teams/5/roster",
		);
		expect(calls[0].ua).toContain("FutbolyticsBot/1.0");
	});
});
