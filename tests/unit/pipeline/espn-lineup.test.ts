import { describe, expect, it } from "vitest";
import { HttpClient } from "../../../scripts/pipeline/lib/http";
import { checkLineupInvariants } from "../../../scripts/pipeline/lineup-invariants";
import {
	fetchSummary,
	type LineupPlayer,
	normalizeLineups,
	summaryUrl,
	type TeamLineup,
} from "../../../scripts/pipeline/sources/espn-lineup";
import {
	espnLineupPlayerSchema,
	espnSummarySchema,
} from "../../../scripts/pipeline/sources/espn-lineup.schema";
import { SourceError } from "../../../scripts/pipeline/sources/types";
import { loadFixture } from "./helpers";

const fulltime = () => loadFixture("espn-summary-2026-fulltime.json");
const aet = () => loadFixture("espn-summary-2026-aet.json");

describe("schema del summary de ESPN", () => {
	it("solo exige el id del jugador; el resto es opcional", () => {
		const p = espnLineupPlayerSchema.parse({ athlete: { id: 7 } });
		expect(p.athlete.id).toBe("7");
		expect(p.position).toBeUndefined();
		expect(espnLineupPlayerSchema.safeParse({ athlete: {} }).success).toBe(
			false,
		);
	});
	it("acepta una respuesta sin rosters ni header", () => {
		expect(espnSummarySchema.safeParse({}).success).toBe(true);
		expect(espnSummarySchema.safeParse({ rosters: [] }).success).toBe(true);
	});
	it("rechaza lo que no es un objeto o tiene rosters que no es lista", () => {
		expect(espnSummarySchema.safeParse(null).success).toBe(false);
		expect(espnSummarySchema.safeParse({ rosters: "x" }).success).toBe(false);
	});
	it("las muestras reales recortadas son validas", () => {
		expect(espnSummarySchema.safeParse(fulltime()).success).toBe(true);
		expect(espnSummarySchema.safeParse(aet()).success).toBe(true);
	});
});

describe("normalizeLineups (partido en 90 minutos)", () => {
	const snap = normalizeLineups(fulltime(), "401841491");
	const [home, away] = snap.teams;
	const by = (t: TeamLineup, id: string) =>
		t.players.find((p) => p.externalId === id) as LineupPlayer;

	it("lee estado, formaciones y equipos", () => {
		expect(snap).toMatchObject({
			payloadEventId: "401841491",
			statusName: "STATUS_FULL_TIME",
			completed: true,
			endMinute: 90,
		});
		expect([home.teamExtId, home.formation]).toEqual(["17", "4-2-3-1"]);
		expect([away.teamExtId, away.formation]).toEqual(["9739", "4-4-2"]);
		expect(home.players).toHaveLength(23);
		expect(home.published && away.published).toBe(true);
		expect(home.issues).toEqual([]);
	});

	it("11 titulares con lugares 1..11 unicos por equipo", () => {
		for (const t of snap.teams) {
			const starters = t.players.filter((p) => p.isStarter);
			expect(starters).toHaveLength(11);
			expect(
				starters
					.map((p) => p.formationPlace)
					.sort((a, b) => (a ?? 0) - (b ?? 0)),
			).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
			expect(
				t.players
					.filter((p) => !p.isStarter)
					.every((p) => p.formationPlace === null),
			).toBe(true);
			expect(checkLineupInvariants(t).errors).toEqual([]);
		}
	});

	it("titular que juega todo el partido y titular reemplazado", () => {
		expect(by(home, "195621")).toMatchObject({
			name: "Jeremias Ledesma",
			positionCode: "G",
			positionGroup: "GK",
			minutes: 90,
			subbedOutMinute: null,
			stats: expect.objectContaining({ saves: 4 }),
		});
		expect(by(home, "108223")).toMatchObject({
			isStarter: true,
			minutes: 85,
			subbedOutMinute: 85,
		});
	});

	it("suplente que entra: minutos = fin - entrada; el que no entra, 0", () => {
		expect(by(home, "172427")).toMatchObject({
			isStarter: false,
			positionCode: "SUB",
			positionGroup: null,
			minutes: 5,
			subbedInMinute: 85,
		});
		expect(by(away, "312192")).toMatchObject({
			minutes: 45,
			subbedInMinute: 45,
		});
		expect(
			home.players.filter((p) => !p.isStarter && p.minutes === 0).length,
		).toBe(home.players.length - 11 - 5);
	});

	it("stats del jugador", () => {
		expect(by(away, "204737").stats).toMatchObject({
			goals: 1,
			shots: 2,
			shotsOnTarget: 2,
			foulsCommitted: 1,
			foulsSuffered: 1,
		});
		expect(by(away, "249300").stats.ownGoals).toBe(1);
		expect(by(away, "273948").stats.yellowCards).toBe(1);
		expect(by(away, "227931").stats.offsides).toBe(1);
	});
});

describe("normalizeLineups (alargue, STATUS_FINAL_AET)", () => {
	const snap = normalizeLineups(aet(), "401872179");
	const [home, away] = snap.teams;
	const by = (t: TeamLineup, id: string) =>
		t.players.find((p) => p.externalId === id) as LineupPlayer;

	it("el fin del partido es 120", () => {
		expect(snap.endMinute).toBe(120);
		expect(by(home, "195621").minutes).toBe(120);
	});
	it("titular reemplazado en el alargue y suplente que entra ahi", () => {
		expect(by(home, "318291")).toMatchObject({
			minutes: 105,
			subbedOutMinute: 105,
		});
		expect(by(home, "114906")).toMatchObject({
			minutes: 15,
			subbedInMinute: 105,
		});
		expect(by(home, "342003")).toMatchObject({
			minutes: 5,
			subbedInMinute: 115,
		});
	});
	it("tiempo agregado '90'+1'': sale en 91 y juega 91 de 120", () => {
		expect(by(home, "307599")).toMatchObject({
			minutes: 91,
			subbedOutMinute: 91,
		});
	});
	it("expulsado: juega hasta la roja (sin cambio de salida)", () => {
		expect(by(away, "301950")).toMatchObject({
			minutes: 96,
			subbedOutMinute: null,
			stats: expect.objectContaining({ redCards: 1 }),
		});
	});
	it("suplente que entra y sale: salida menos entrada", () => {
		expect(by(away, "276283")).toMatchObject({
			minutes: 17,
			subbedInMinute: 82,
			subbedOutMinute: 99,
		});
	});
	it("posicion fuera de position_codes (CD) se mapea a su grupo", () => {
		expect(by(away, "271473")).toMatchObject({
			positionCode: "CD",
			positionGroup: "DEF",
		});
	});
});

describe("normalizeLineups, casos borde", () => {
	it("sin rosters: nada publicado, sin error", () => {
		const s = normalizeLineups({ header: { id: "1" } }, "1");
		expect(s.teams).toEqual([]);
		const t = normalizeLineups(
			{ rosters: [{ team: { id: "1" }, roster: [] }] },
			"1",
		);
		expect(t.teams[0].published).toBe(false);
		expect(t.completed).toBeNull();
		expect(t.endMinute).toBe(90);
	});
	it("un jugador sin id invalida al equipo (issue), no al resto", () => {
		const raw = fulltime() as { rosters: { roster: unknown[] }[] };
		raw.rosters[0].roster.push({ starter: false, athlete: {} });
		const s = normalizeLineups(raw, "401841491");
		expect(s.teams[0].issues).toHaveLength(1);
		expect(s.teams[1].issues).toEqual([]);
		expect(checkLineupInvariants(s.teams[0]).errors.length).toBeGreaterThan(0);
	});
	it("una respuesta que no es un objeto lanza schema_error", () => {
		expect(() => normalizeLineups("<html>", "9")).toThrow(SourceError);
	});
});

describe("invariantes de alineacion", () => {
	const team = (mutate: (t: TeamLineup) => void): TeamLineup => {
		const t = structuredClone(
			normalizeLineups(fulltime(), "401841491").teams[0],
		);
		mutate(t);
		return t;
	};
	it("10 titulares es invalido", () => {
		const t = team((x) => {
			const s = x.players.find((p) => p.isStarter) as LineupPlayer;
			s.isStarter = false;
			s.formationPlace = null;
		});
		expect(checkLineupInvariants(t).errors.join()).toMatch(/10 titulares/);
	});
	it("formation_place repetido o fuera de rango es invalido", () => {
		const dup = team((x) => {
			const s = x.players.filter((p) => p.isStarter);
			s[1].formationPlace = s[0].formationPlace;
		});
		expect(checkLineupInvariants(dup).errors.join()).toMatch(/repetido/);
		const out = team((x) => {
			(x.players.find((p) => p.isStarter) as LineupPlayer).formationPlace = 12;
		});
		expect(checkLineupInvariants(out).errors.join()).toMatch(/fuera de 1..11/);
	});
	it("formacion ausente, mal formada o que no suma 10 es invalida", () => {
		expect(
			checkLineupInvariants(
				team((x) => {
					x.formation = null;
				}),
			).errors.join(),
		).toMatch(/sin formacion/);
		expect(
			checkLineupInvariants(
				team((x) => {
					x.formation = "442";
				}),
			).errors.join(),
		).toMatch(/formato invalido/);
		expect(
			checkLineupInvariants(
				team((x) => {
					x.formation = "4-4-3";
				}),
			).errors.join(),
		).toMatch(/incoherente/);
	});
	it("un jugador repetido es invalido; sin arquero solo advierte", () => {
		const dup = team((x) => {
			x.players.push({ ...x.players[0] });
		});
		expect(checkLineupInvariants(dup).errors.join()).toMatch(/repetidos/);
		const noGk = team((x) => {
			for (const p of x.players)
				if (p.positionGroup === "GK") p.positionGroup = "DEF";
		});
		const r = checkLineupInvariants(noGk);
		expect(r.errors).toEqual([]);
		expect(r.warnings).toContain("sin arquero titular");
	});
});

describe("fetchSummary", () => {
	it("usa el HttpClient: UA honesto y sin reintentos ante 429", async () => {
		const calls: Array<{ url: string; headers: Record<string, string> }> = [];
		const http = new HttpClient({
			fetchImpl: (async (url: string, init: RequestInit) => {
				calls.push({ url, headers: init.headers as Record<string, string> });
				return new Response("x", { status: 429 });
			}) as unknown as typeof fetch,
			sleep: async () => undefined,
			random: () => 0,
			env: {},
		});
		await expect(
			fetchSummary(http, "arg.1", "401841491"),
		).rejects.toMatchObject({
			status: 429,
		});
		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe(summaryUrl("arg.1", "401841491"));
		expect(calls[0].url).toBe(
			"https://site.api.espn.com/apis/site/v2/sports/soccer/arg.1/summary?event=401841491",
		);
		expect(calls[0].headers["user-agent"]).toMatch(/^FutbolyticsBot\//);
	});
});
