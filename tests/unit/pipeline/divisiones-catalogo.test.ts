import { describe, expect, it } from "vitest";
import { buildBracket, trimEmptyLeadingRounds } from "@/lib/analytics/bracket";
import { matchStage } from "@/lib/analytics/matches";
import { getCompetitionByKey, usesCupLayout } from "@/lib/competitions";
import { cupBracketRound } from "@/lib/data/tournaments";
import { homeProfileOf } from "@/lib/ui/home-format";
import { getProfile } from "../../../scripts/pipeline/profiles";

const DIVISIONES = ["ar/primera-nacional", "ar/primera-b"] as const;

describe("divisiones argentinas en el catalogo", () => {
	it("son divisiones live de Argentina con tablas, fixture, llaves y equipos (sin promedios), con perfil habilitado y liga coincidente", () => {
		for (const key of DIVISIONES) {
			const c = getCompetitionByKey(key);
			expect(c, key).not.toBeNull();
			expect(c).toMatchObject({
				country: "AR",
				scope: "ar",
				status: "live",
				format: "division",
			});
			expect(c && usesCupLayout(c)).toBe(true);
			expect(c?.sections).toEqual(["tablas", "fixture", "llaves", "equipos"]);
			expect(c && homeProfileOf(c).format).toBe("zones-knockout");
			const perfil = getProfile(key);
			expect(perfil?.enabled).toBe(true);
			expect(perfil?.leagueSlug).toBe(c?.leagueSlug);
		}
	});

	it("Primera Nacional: el reducido va de octavos (ronda 1) a la final del reducido (ronda 4)", () => {
		const c = getCompetitionByKey("ar/primera-nacional");
		expect(c?.bracketPhases).toEqual(["reducido"]);
		expect(cupBracketRound("reducido", 1, c?.stageOffsets)).toBe(1);
		expect(cupBracketRound("reducido", 4, c?.stageOffsets)).toBe(4);
		expect(matchStage("reducido", "playoff", 2, c?.stageOffsets)).toEqual({
			key: "cuartos",
		});
	});

	it("Primera B: los playoffs de ascenso (3 rondas) son cuartos, semifinal y final", () => {
		const c = getCompetitionByKey("ar/primera-b");
		expect(c?.bracketPhases).toEqual(["ascenso"]);
		expect(cupBracketRound("ascenso", 1, c?.stageOffsets)).toBe(2);
		expect(cupBracketRound("ascenso", 3, c?.stageOffsets)).toBe(4);
		expect(matchStage("ascenso", "playoff", 1, c?.stageOffsets)).toEqual({
			key: "cuartos",
		});
		expect(matchStage("ascenso", "playoff", 3, c?.stageOffsets)).toEqual({
			key: "final",
		});
	});

	it("Primera B: con las rondas 2-4 cargadas el cuadro recorta los octavos vacios", () => {
		const m = (id: string, round: number, tie: string, leg: number) => ({
			id,
			round,
			date: "2026-11-01T22:00:00Z",
			status: "finished" as const,
			homeId: leg === 1 ? "a" : "b",
			awayId: leg === 1 ? "b" : "a",
			homeScore: 1,
			awayScore: 0,
			homePenalties: null,
			awayPenalties: null,
			tieKey: tie,
			leg,
		});
		const b = trimEmptyLeadingRounds(
			buildBracket([m("1", 2, "t1", 1), m("2", 2, "t1", 2)]),
		);
		expect(b.rounds[0].stage).toBe("cuartos");
	});
});
