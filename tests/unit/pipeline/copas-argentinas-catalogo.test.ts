import { describe, expect, it } from "vitest";
import { buildBracket, trimEmptyLeadingRounds } from "@/lib/analytics/bracket";
import { matchStage } from "@/lib/analytics/matches";
import { getCompetitionByKey, usesCupLayout } from "@/lib/competitions";
import { cupBracketRound } from "@/lib/data/tournaments";
import { homeProfileOf } from "@/lib/ui/home-format";
import { getProfile } from "../../../scripts/pipeline/profiles";

const COPAS = [
	"ar/copa-argentina",
	"ar/supercopa-argentina",
	"ar/trofeo-de-campeones",
] as const;

describe("copas argentinas en el catalogo", () => {
	it("son copas live de Argentina, sin tablas ni promedios, con perfil habilitado y liga coincidente", () => {
		for (const key of COPAS) {
			const c = getCompetitionByKey(key);
			expect(c, key).not.toBeNull();
			expect(c).toMatchObject({ country: "AR", scope: "ar", status: "live" });
			expect(c?.format).toBe("cup");
			expect(c && usesCupLayout(c)).toBe(true);
			expect(c?.sections).toEqual(["fixture", "llaves", "equipos"]);
			const perfil = getProfile(key);
			expect(perfil?.enabled).toBe(true);
			expect(perfil?.leagueSlug).toBe(c?.leagueSlug);
		}
	});

	it("el inicio no pide grupos: el perfil de copa solo muestra posiciones si hay datos", () => {
		const c = getCompetitionByKey("ar/copa-argentina");
		expect(c && homeProfileOf(c).format).toBe("cup-groups-knockout");
	});

	it("Copa Argentina: ronda 3 de eliminatorias = octavos y ronda 6 = final", () => {
		const c = getCompetitionByKey("ar/copa-argentina");
		const o = c?.stageOffsets;
		expect(cupBracketRound("eliminatorias", 3, o)).toBe(1);
		expect(cupBracketRound("eliminatorias", 6, o)).toBe(4);
		expect(cupBracketRound("eliminatorias", 1, o)).toBe(-1);
		expect(matchStage("eliminatorias", "playoff", 1, o)).toEqual({
			key: "treintaidosavos",
		});
		expect(matchStage("eliminatorias", "playoff", 3, o)).toEqual({
			key: "octavos",
		});
		expect(matchStage("eliminatorias", "playoff", 6, o)).toEqual({
			key: "final",
		});
	});

	it("Supercopa y Trofeo: la final unica va a la ronda 4", () => {
		for (const key of COPAS.slice(1)) {
			const c = getCompetitionByKey(key);
			expect(c?.bracketPhases).toEqual(["final"]);
			expect(cupBracketRound("final", 1, c?.stageOffsets)).toBe(4);
		}
	});
});

describe("trimEmptyLeadingRounds", () => {
	const final = {
		id: "m1",
		round: 4,
		date: "2026-02-20T22:00:00Z",
		status: "finished" as const,
		homeId: "a",
		awayId: "b",
		homeScore: 1,
		awayScore: 0,
		homePenalties: null,
		awayPenalties: null,
		tieKey: null,
		leg: null,
	};

	it("una final unica deja una sola ronda, sin conectores", () => {
		const b = trimEmptyLeadingRounds(buildBracket([final]));
		expect(b.rounds).toHaveLength(1);
		expect(b.rounds[0].stage).toBe("final");
		expect(b.rounds[0].nodes[0].hasSources).toBe(false);
	});

	it("sin partidos o con la primera ronda cargada no cambia nada", () => {
		const vacio = buildBracket([]);
		expect(trimEmptyLeadingRounds(vacio)).toBe(vacio);
		const lleno = buildBracket([{ ...final, round: 1 }, final]);
		expect(trimEmptyLeadingRounds(lleno)).toBe(lleno);
	});
});
