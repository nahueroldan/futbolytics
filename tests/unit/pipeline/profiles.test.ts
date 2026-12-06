import { describe, expect, it } from "vitest";
import { COMPETITIONS, getCompetitionByKey } from "@/lib/competitions";
import {
	AR_LIGA_PROFESIONAL,
	enabledProfiles,
	getProfile,
	PROFILES,
} from "../../../scripts/pipeline/profiles";
import { parseArgs, selectProfiles } from "../../../scripts/pipeline/run";
import { phaseFromEspnSlug } from "../../../scripts/pipeline/sources/espn";

describe("paridad catalogo <-> perfiles", () => {
	it("cada perfil habilitado existe en el catalogo con el mismo scope y slug de liga", () => {
		// Un perfil deshabilitado (aun sin publicar) puede no estar en el catalogo.
		for (const p of enabledProfiles()) {
			const c = getCompetitionByKey(p.key);
			expect(
				c,
				`perfil ${p.key} sin competencia en el catalogo`,
			).not.toBeNull();
			expect(c?.scope).toBe(p.scope);
			expect(c?.leagueSlug).toBe(p.leagueSlug);
		}
	});

	it("un perfil deshabilitado que esta en el catalogo no puede estar 'live'", () => {
		for (const p of PROFILES.filter((x) => !x.enabled)) {
			const c = getCompetitionByKey(p.key);
			if (c) expect(c.status).not.toBe("live");
		}
	});

	it("cada competencia 'live' del catalogo tiene un perfil habilitado", () => {
		for (const c of COMPETITIONS.filter((x) => x.status === "live")) {
			const p = getProfile(`${c.scope}/${c.slug}`);
			expect(
				p,
				`competencia live ${c.scope}/${c.slug} sin perfil`,
			).not.toBeNull();
			expect(p?.enabled).toBe(true);
			expect(p?.scope).toBe(c.scope);
			expect(p?.leagueSlug).toBe(c.leagueSlug);
		}
	});

	it("los perfiles habilitados son competencias live y las claves no se repiten", () => {
		for (const p of enabledProfiles())
			expect(getCompetitionByKey(p.key)?.status).toBe("live");
		expect(new Set(PROFILES.map((p) => p.key)).size).toBe(PROFILES.length);
	});
});

describe("perfil de la Liga Profesional", () => {
	const lpf = getProfile("ar/liga-profesional");

	it("conserva los valores que antes estaban fijos", () => {
		expect(lpf).toMatchObject({
			scope: "ar",
			leagueSlug: "liga-profesional",
			syncSource: "lpf",
			sources: ["promiedos", "espn"],
			invariants: { teams: 30, zoneRounds: 16, zones: 2 },
			rules: { relegation: true, playoffs: true },
		});
		expect(lpf?.espn.leagueSlug).toBe("arg.1");
		expect(lpf?.espn.standingsTypes).toEqual([
			{ seasonType: 1, phase: "apertura" },
			{ seasonType: 6, phase: "clausura" },
		]);
	});

	it("mapea los slugs de season de ESPN como antes", () => {
		expect(phaseFromEspnSlug("torneo-apertura")).toEqual({
			phase: "apertura",
			stage: null,
		});
		expect(phaseFromEspnSlug("clausura---round-of-16")).toEqual({
			phase: "clausura-playoffs",
			stage: 1,
		});
		expect(phaseFromEspnSlug("apertura---final")).toEqual({
			phase: "apertura-playoffs",
			stage: 4,
		});
		expect(phaseFromEspnSlug("toString")).toBeNull();
	});
});

describe("--competition", () => {
	it("sin flag recorre los perfiles habilitados", () => {
		expect(selectProfiles().map((p) => p.key)).toEqual(
			enabledProfiles().map((p) => p.key),
		);
		expect(parseArgs(["--mode=full"]).competition).toBeUndefined();
	});

	it("con flag elige ese perfil y rechaza uno desconocido", () => {
		const { competition } = parseArgs([
			"--mode=results",
			"--competition=ar/liga-profesional",
		]);
		expect(selectProfiles(competition).map((p) => p.key)).toEqual([
			"ar/liga-profesional",
		]);
		expect(() => parseArgs(["--competition=xx/nada"])).toThrow(
			/--competition invalida/,
		);
	});
});

describe("alineaciones en el CLI", () => {
	it("full y results las incluyen; backfill no", () => {
		expect(parseArgs(["--mode=full"]).lineups).toBe(true);
		expect(parseArgs(["--mode=results"]).lineups).toBe(true);
		expect(parseArgs(["--mode=backfill"]).lineups).toBe(false);
		expect(parseArgs([]).lineups).toBe(true);
	});
	it("--lineups-only corre solo las alineaciones (modo lineups)", () => {
		expect(parseArgs(["--lineups-only"])).toMatchObject({
			mode: "lineups",
			lineups: true,
			roster: false,
		});
		expect(parseArgs(["--mode=full", "--lineups-only"]).mode).toBe("lineups");
		expect(() => parseArgs(["--lineups-only", "--roster-only"])).toThrow(
			/excluyentes/,
		);
	});
	it("--lineups-limit=N pisa el tope del perfil y se valida", () => {
		expect(parseArgs(["--lineups-limit=5"]).lineupsLimit).toBe(5);
		expect(parseArgs(["--lineups-limit=0"]).lineupsLimit).toBe(0);
		expect(parseArgs([]).lineupsLimit).toBeUndefined();
		expect(() => parseArgs(["--lineups-limit=-1"])).toThrow(/--lineups-limit/);
		expect(() => parseArgs(["--lineups-limit=x"])).toThrow(/--lineups-limit/);
	});
	it("el perfil de la LPF declara el tope por corrida", () => {
		expect(AR_LIGA_PROFESIONAL.lineups).toEqual({
			maxPerRun: 60,
			resultsMaxPerRun: 10,
		});
	});
});

describe("plantel en el CLI", () => {
	it("--mode=full incluye el plantel; results y backfill no", () => {
		expect(parseArgs(["--mode=full"])).toMatchObject({
			mode: "full",
			roster: true,
		});
		expect(parseArgs(["--mode=results"]).roster).toBe(false);
		expect(parseArgs(["--mode=backfill"]).roster).toBe(false);
		expect(parseArgs([]).roster).toBe(false);
	});

	it("--roster-only corre solo el plantel (modo roster), sea cual sea --mode", () => {
		expect(parseArgs(["--roster-only"])).toMatchObject({
			mode: "roster",
			roster: false,
		});
		expect(parseArgs(["--mode=full", "--roster-only"]).mode).toBe("roster");
	});

	it("--mode=roster no es un valor valido (se usa el flag)", () => {
		expect(() => parseArgs(["--mode=roster"])).toThrow(/--mode invalido/);
	});

	it("el perfil de la LPF declara el plantel y su slug de ESPN", () => {
		expect(AR_LIGA_PROFESIONAL.roster).toEqual({
			minPlayers: 15,
			maxPlayers: 60,
		});
		expect(AR_LIGA_PROFESIONAL.espn.leagueSlug).toBe("arg.1");
	});
});
