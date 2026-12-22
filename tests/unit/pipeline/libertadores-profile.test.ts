import { describe, expect, it } from "vitest";
import {
	checkKnockoutInvariants,
	checkSnapshotInvariants,
} from "../../../scripts/pipeline/invariants";
import {
	CONMEBOL_LIBERTADORES,
	enabledProfiles,
	getProfile,
} from "../../../scripts/pipeline/profiles";
import {
	normalizeScoreboard,
	normalizeStandings,
	phaseFromEspnSlug,
} from "../../../scripts/pipeline/sources/espn";
import {
	espnScoreboardSchema,
	espnStandingsSchema,
} from "../../../scripts/pipeline/sources/espn.schema";
import type {
	NormalizedFixture,
	SourceSnapshot,
} from "../../../scripts/pipeline/sources/types";
import { loadFixture } from "./helpers";

const P = CONMEBOL_LIBERTADORES;
const KNOCKOUT = (phase: string) => {
	const k = P.invariants.knockout?.find((x) => x.phase === phase);
	if (!k) throw new Error(`sin knockout ${phase}`);
	return k;
};

/** Captura REAL recortada de la edicion 2026 (155 partidos) y sus posiciones de grupos. */
function snapshot(mutate?: (f: NormalizedFixture[]) => NormalizedFixture[]): {
	snap: SourceSnapshot;
	warnings: string[];
} {
	const warnings: string[] = [];
	const board = espnScoreboardSchema.parse(
		loadFixture("espn-libertadores-scoreboard-2026.json"),
	);
	const fixtures = normalizeScoreboard(board, warnings, P);
	const standings = normalizeStandings(
		espnStandingsSchema.parse(
			loadFixture("espn-libertadores-standings-2026.json"),
		),
		"grupos",
	);
	return {
		snap: {
			source: "espn",
			fetchedAt: "2026-12-06T00:00:00.000Z",
			fixtures: mutate ? mutate(fixtures) : fixtures,
			standings,
			relegation: [],
			warnings,
			raw: [],
		},
		warnings,
	};
}

const check = (fixtures: NormalizedFixture[], phase: string) => {
	const errors: string[] = [];
	const warnings: string[] = [];
	checkKnockoutInvariants(
		fixtures.filter((f) => f.phaseHint === phase),
		KNOCKOUT(phase),
		errors,
		warnings,
	);
	return { errors, warnings };
};

describe("perfil de la Copa Libertadores", () => {
	it("esta registrado y HABILITADO (competencia publicada): el job programado la recorre despues de la LPF", () => {
		expect(getProfile("conmebol/libertadores")).toBe(P);
		expect(P.enabled).toBe(true);
		expect(enabledProfiles().map((p) => p.key)).toEqual([
			"ar/liga-profesional",
			"conmebol/libertadores",
			"ar/primera-nacional",
			"ar/primera-b",
			"ar/copa-argentina",
			"ar/supercopa-argentina",
			"ar/trofeo-de-campeones",
		]);
	});

	it("declara liga, fuente, reglamento y zona horaria de visualizacion", () => {
		expect(P).toMatchObject({
			scope: "conmebol",
			leagueSlug: "conmebol-libertadores",
			sources: ["espn"],
			rules: { relegation: false, playoffs: false },
			displayTimeZone: { id: "America/Argentina/Buenos_Aires" },
		});
		expect(P.displayTimeZone?.label).toEqual({
			es: "hora de Argentina",
			en: "Argentina time",
		});
		expect(P.espn.leagueSlug).toBe("conmebol.libertadores");
		expect(P.espn.standingsTypes).toEqual([{ seasonType: 4, phase: "grupos" }]);
		expect(P.invariants).toMatchObject({ teams: 32, zoneRounds: 6, zones: 8 });
	});

	it("mapea los 8 slugs de season de ESPN a fase y ronda", () => {
		const map = (slug: string) => phaseFromEspnSlug(slug, P);
		expect(map("first-stage")).toEqual({ phase: "previa", stage: 1 });
		expect(map("second-stage")).toEqual({ phase: "previa", stage: 2 });
		expect(map("third-stage")).toEqual({ phase: "previa", stage: 3 });
		expect(map("group-stage")).toEqual({ phase: "grupos", stage: null });
		expect(map("round-of-16")).toEqual({ phase: "eliminatorias", stage: 1 });
		expect(map("quarterfinals")).toEqual({ phase: "eliminatorias", stage: 2 });
		expect(map("semifinals")).toEqual({ phase: "eliminatorias", stage: 3 });
		expect(map("final")).toEqual({ phase: "final", stage: 1 });
		expect(map("torneo-apertura")).toBeNull();
	});
});

describe("captura real de la Libertadores 2026", () => {
	const { snap, warnings } = snapshot();

	it("normaliza los 155 partidos sin warnings (ni slugs desconocidos ni claves nuevas)", () => {
		expect(snap.fixtures).toHaveLength(155);
		expect(warnings).toEqual([]);
	});

	it("reparte los partidos por fase y ronda como la edicion real", () => {
		const count = (phase: string, round?: number) =>
			snap.fixtures.filter(
				(f) =>
					f.phaseHint === phase && (round === undefined || f.round === round),
			).length;
		expect([
			count("previa", 1),
			count("previa", 2),
			count("previa", 3),
		]).toEqual([6, 16, 8]);
		// Grupos: 8 grupos x 6 partidos = 96, en 6 fechas derivadas de 16 partidos.
		expect(count("grupos")).toBe(96);
		for (let r = 1; r <= 6; r++) expect(count("grupos", r)).toBe(16);
		expect([
			count("eliminatorias", 1),
			count("eliminatorias", 2),
			count("eliminatorias", 3),
		]).toEqual([16, 8, 4]);
		expect(count("final")).toBe(1);
	});

	it("pasa los invariantes del perfil (zonas, fechas y eliminatorias)", () => {
		expect(checkSnapshotInvariants(snap, P)).toEqual({
			errors: [],
			warnings: [],
		});
	});

	it("las posiciones traen 8 grupos de 4 equipos", () => {
		const groups = new Map<string, number>();
		for (const s of snap.standings)
			groups.set(s.group, (groups.get(s.group) ?? 0) + 1);
		expect([...groups.keys()].sort()).toEqual([..."ABCDEFGH"]);
		expect([...groups.values()].every((n) => n === 4)).toBe(true);
		for (const s of snap.standings) expect(s.played).toBe(6);
	});

	it("la ida y vuelta lleva leg y tieKey; la final y los grupos no", () => {
		for (const f of snap.fixtures) {
			if (f.phaseHint === "previa" || f.phaseHint === "eliminatorias") {
				expect([1, 2]).toContain(f.leg);
				expect(f.tieKey).toMatch(new RegExp(`^${f.phaseHint}:\\d+:\\d+$`));
			} else {
				expect(f.leg ?? null).toBeNull();
				expect(f.tieKey ?? null).toBeNull();
			}
		}
		const ties = new Map<string, number>();
		for (const f of snap.fixtures)
			if (f.tieKey) ties.set(f.tieKey, (ties.get(f.tieKey) ?? 0) + 1);
		expect([...ties.values()].every((n) => n === 2)).toBe(true);
		expect(ties.size).toBe(snap.fixtures.filter((f) => f.tieKey).length / 2);
	});

	it("los 13 partidos con tanda de penales son todos la vuelta de un cruce con global empatado", () => {
		const pens = snap.fixtures.filter((f) => f.homePenalties != null);
		expect(pens).toHaveLength(13);
		for (const f of pens) {
			expect(f.leg).toBe(2);
			expect(f.status).toBe("finished");
			expect(f.homePenalties).not.toBe(f.awayPenalties);
		}
	});

	it("la final es un partido unico terminado", () => {
		const final = snap.fixtures.filter((f) => f.phaseHint === "final");
		expect(final).toHaveLength(1);
		expect(final[0]).toMatchObject({ status: "finished", round: 1 });
	});
});

describe("invariantes de eliminatorias (casos rotos)", () => {
	const { snap } = snapshot();
	const phase = (name: string) =>
		snap.fixtures.filter((f) => f.phaseHint === name);
	const clone = (list: NormalizedFixture[]) => list.map((f) => ({ ...f }));

	it("la captura real no tiene errores ni avisos", () => {
		for (const name of ["previa", "eliminatorias", "final"])
			expect(check(snap.fixtures, name)).toEqual({ errors: [], warnings: [] });
	});

	it("una ida y vuelta sin tieKey o sin leg es un error", () => {
		const list = clone(phase("eliminatorias"));
		list[0].tieKey = null;
		list[1].leg = null;
		const { errors } = check(list, "eliminatorias");
		expect(errors.some((e) => /sin tieKey/.test(e))).toBe(true);
		expect(errors.some((e) => /sin leg 1 o 2/.test(e))).toBe(true);
	});

	it("la final con leg o con dos partidos es un error", () => {
		const [final] = phase("final");
		const withLeg = check([{ ...final, leg: 1 }], "final");
		expect(withLeg.errors.some((e) => /partido unico con leg/.test(e))).toBe(
			true,
		);
		const two = check(
			[final, { ...final, externalId: "x", awayTeamExtId: "999" }],
			"final",
		);
		expect(two.errors.some((e) => /cruces \(maximo 1\)/.test(e))).toBe(true);
	});

	it("penales en la ida, o con el global sin empatar, son un error", () => {
		const list = clone(phase("eliminatorias"));
		const first = list.find((f) => f.leg === 1);
		if (!first) throw new Error("sin ida");
		first.homePenalties = 4;
		first.awayPenalties = 3;
		expect(
			check(list, "eliminatorias").errors.some((e) =>
				/penales en la ida/.test(e),
			),
		).toBe(true);

		const list2 = clone(phase("eliminatorias"));
		const decided = list2.find((f) => f.leg === 2 && f.homePenalties == null);
		if (!decided) throw new Error("sin vuelta sin penales");
		decided.homePenalties = 4;
		decided.awayPenalties = 2;
		expect(
			check(list2, "eliminatorias").errors.some((e) =>
				/penales con el global sin empatar/.test(e),
			),
		).toBe(true);
	});

	it("global empatado sin penales es solo un aviso (ESPN puede demorar la tanda)", () => {
		const list = clone(phase("eliminatorias"));
		const withPens = list.find((f) => f.homePenalties != null);
		if (!withPens) throw new Error("sin penales");
		withPens.homePenalties = null;
		withPens.awayPenalties = null;
		const { errors, warnings } = check(list, "eliminatorias");
		expect(errors).toEqual([]);
		expect(warnings.some((w) => /global empatado y sin penales/.test(w))).toBe(
			true,
		);
	});

	it("tres partidos en un cruce, o una vuelta sin localia invertida, son un error", () => {
		const list = clone(phase("eliminatorias"));
		const tie = list.filter((f) => f.tieKey === list[0].tieKey);
		list.push({ ...tie[0], externalId: "extra" });
		expect(
			check(list, "eliminatorias").errors.some((e) =>
				/maximo 2: ida y vuelta/.test(e),
			),
		).toBe(true);

		const list2 = clone(phase("eliminatorias"));
		const leg2 = list2.find((f) => f.leg === 2);
		if (!leg2) throw new Error("sin vuelta");
		[leg2.homeTeamExtId, leg2.awayTeamExtId] = [
			leg2.awayTeamExtId,
			leg2.homeTeamExtId,
		];
		expect(
			check(list2, "eliminatorias").errors.some((e) =>
				/no invierte la localia/.test(e),
			),
		).toBe(true);
	});

	it("mas cruces que el tope de la ronda es un error; menos es una ronda incompleta", () => {
		const list = clone(phase("eliminatorias"));
		const semis = list.filter((f) => f.round === 3);
		// Un tercer cruce en semifinales (tope 2).
		list.push(
			{
				...semis[0],
				externalId: "s1",
				homeTeamExtId: "9001",
				awayTeamExtId: "9002",
				tieKey: "eliminatorias:9001:9002",
			},
			{
				...semis[0],
				externalId: "s2",
				homeTeamExtId: "9003",
				awayTeamExtId: "9004",
				tieKey: "eliminatorias:9003:9004",
			},
		);
		expect(
			check(list, "eliminatorias").errors.some((e) =>
				/ronda 3: 4 cruces \(maximo 2\)/.test(e),
			),
		).toBe(true);
		const partial = phase("eliminatorias").filter((f) => f.round < 3);
		expect(check(partial, "eliminatorias").errors).toEqual([]);
	});

	it("un equipo en dos cruces de la misma ronda es un error", () => {
		const list = clone(phase("eliminatorias"));
		const r1 = list.filter((f) => f.round === 1);
		const other = r1.find((f) => f.tieKey !== r1[0].tieKey);
		if (!other) throw new Error("sin otro cruce");
		other.homeTeamExtId = r1[0].homeTeamExtId;
		expect(
			check(list, "eliminatorias").errors.some((e) => /en dos cruces/.test(e)),
		).toBe(true);
	});
});

describe("invariantes de la fase de grupos (casos rotos)", () => {
	it("un grupo de 5 equipos o 33 equipos en la fase invalida el snapshot", () => {
		const { snap } = snapshot();
		const broken = {
			...snap,
			standings: [
				...snap.standings,
				{ ...snap.standings[0], teamExtId: "99999" },
			],
		};
		expect(
			checkSnapshotInvariants(broken, P).errors.some((e) =>
				/se esperaban 8 zonas de 4/.test(e),
			),
		).toBe(true);
		const { snap: s2 } = snapshot((fx) =>
			fx.map((f, i) =>
				i === fx.findIndex((x) => x.phaseHint === "grupos")
					? { ...f, homeTeamExtId: "99999" }
					: f,
			),
		);
		expect(
			checkSnapshotInvariants(s2, P).errors.some((e) =>
				/fase grupos: 33 equipos distintos/.test(e),
			),
		).toBe(true);
	});

	it("la LPF no declara eliminatorias: sus invariantes no cambian", () => {
		const lpf = getProfile("ar/liga-profesional");
		expect(lpf?.invariants.knockout).toBeUndefined();
	});
});
