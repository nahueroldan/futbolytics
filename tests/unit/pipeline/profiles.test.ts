import { describe, expect, it } from "vitest";
import { COMPETITIONS, getCompetitionByKey } from "@/lib/competitions";
import {
	enabledProfiles,
	getProfile,
	PROFILES,
} from "../../../scripts/pipeline/profiles";
import { parseArgs, selectProfiles } from "../../../scripts/pipeline/run";
import { phaseFromEspnSlug } from "../../../scripts/pipeline/sources/espn";

describe("paridad catalogo <-> perfiles", () => {
	it("cada perfil existe en el catalogo con el mismo scope y slug de liga", () => {
		for (const p of PROFILES) {
			const c = getCompetitionByKey(p.key);
			expect(
				c,
				`perfil ${p.key} sin competencia en el catalogo`,
			).not.toBeNull();
			expect(c?.scope).toBe(p.scope);
			expect(c?.leagueSlug).toBe(p.leagueSlug);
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
