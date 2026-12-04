import { describe, expect, it } from "vitest";
import {
	ageFromBirth,
	compareSquad,
	displayName,
	groupAbbr,
	groupSquad,
	heightLabel,
	type SquadPlayerLike,
	squadOpenByDefault,
	statValue,
	toPositionGroup,
	weightLabel,
} from "@/lib/ui/squad";

const p = (
	id: string,
	group: SquadPlayerLike["group"],
	shirt: number | null,
	name = id,
): SquadPlayerLike => ({ id, name, shirt, group });

describe("ageFromBirth", () => {
	const now = new Date("2026-12-04T12:00:00Z");
	it("cuenta los años cumplidos", () => {
		expect(ageFromBirth("2000-12-04", now)).toBe(26);
		expect(ageFromBirth("2000-12-05", now)).toBe(25);
		expect(ageFromBirth("1999-01-01", now)).toBe(27);
	});
	it("devuelve null con fecha faltante, invalida, futura o absurda", () => {
		expect(ageFromBirth(null, now)).toBeNull();
		expect(ageFromBirth("", now)).toBeNull();
		expect(ageFromBirth("no-fecha", now)).toBeNull();
		expect(ageFromBirth("2000-13-01", now)).toBeNull();
		expect(ageFromBirth("2030-01-01", now)).toBeNull();
		expect(ageFromBirth("1900-01-01", now)).toBeNull();
	});
});

describe("toPositionGroup", () => {
	it("acepta los 4 grupos y descarta el resto", () => {
		expect(toPositionGroup("gk")).toBe("GK");
		expect(toPositionGroup("FWD")).toBe("FWD");
		expect(toPositionGroup("CD-L")).toBeNull();
		expect(toPositionGroup(null)).toBeNull();
	});
});

describe("groupSquad / compareSquad", () => {
	const squad = [
		p("d2", "DEF", 4),
		p("f1", "FWD", 9),
		p("g1", "GK", 1),
		p("d1", "DEF", 2),
		p("m1", "MID", null, "Zeta"),
		p("m2", "MID", null, "Alfa"),
		p("x", null, 30),
	];
	it("agrupa en orden arquero a delantero, con los sin posicion al final", () => {
		expect(groupSquad(squad).map((g) => g.key)).toEqual([
			"GK",
			"DEF",
			"MID",
			"FWD",
			"UNK",
		]);
	});
	it("ordena por dorsal y deja sin dorsal al final por nombre; no muta la entrada", () => {
		const before = squad.map((s) => s.id);
		const g = groupSquad(squad);
		expect(g[1].players.map((s) => s.id)).toEqual(["d1", "d2"]);
		expect(g[2].players.map((s) => s.name)).toEqual(["Alfa", "Zeta"]);
		expect(squad.map((s) => s.id)).toEqual(before);
	});
	it("omite los grupos vacios", () => {
		expect(groupSquad([p("g", "GK", 1)]).map((g) => g.key)).toEqual(["GK"]);
		expect(groupSquad([])).toEqual([]);
	});
	it("compareSquad es consistente", () => {
		expect(compareSquad(p("a", "GK", 1), p("b", "GK", 2))).toBeLessThan(0);
		expect(compareSquad(p("a", "GK", null), p("b", "GK", 2))).toBeGreaterThan(
			0,
		);
	});
});

describe("displayName", () => {
	it("usa el apellido del nombre corto", () => {
		expect(displayName("Lionel Messi", "L. Messi")).toBe("Messi");
		expect(displayName("Ángel Di María", "Á. Di María")).toBe("Di María");
		expect(displayName("Julián Álvarez", "J. A. Álvarez")).toBe("Álvarez");
	});
	it("sin nombre corto: nombre completo si es corto, si no la ultima palabra", () => {
		expect(displayName("Juan Perez", null)).toBe("Juan Perez");
		expect(displayName("Enzo Fernandez Gonzalez", undefined)).toBe("Gonzalez");
		expect(displayName("Pele", "")).toBe("Pele");
	});
});

describe("etiquetas y stats", () => {
	it("abreviaturas por idioma", () => {
		expect(groupAbbr("GK", "es")).toBe("ARQ");
		expect(groupAbbr("MID", "es")).toBe("MED");
		expect(groupAbbr("FWD", "en")).toBe("FWD");
		expect(groupAbbr(null, "es")).toBe("—");
	});
	it("statValue muestra — sin stats", () => {
		expect(statValue(null, "goals")).toBe("—");
		expect(
			statValue(
				{
					played: 3,
					starts: 2,
					minutes: 200,
					goals: 0,
					assists: 1,
					yellowCards: 0,
					redCards: 0,
					shots: 0,
					shotsOnTarget: 0,
					saves: 0,
					fouls: 0,
				},
				"goals",
			),
		).toBe("0");
	});
	it("altura y peso", () => {
		expect(heightLabel(182, "es")).toBe("1,82 m");
		expect(heightLabel(182, "en")).toBe("1.82 m");
		expect(heightLabel(null, "es")).toBeNull();
		expect(weightLabel(75)).toBe("75 kg");
		expect(weightLabel(null)).toBeNull();
	});
});

describe("squadOpenByDefault", () => {
	it("abre todo con 12 jugadores o menos y pliega con mas", () => {
		expect(squadOpenByDefault(0)).toBe(true);
		expect(squadOpenByDefault(11)).toBe(true);
		expect(squadOpenByDefault(12)).toBe(true);
		expect(squadOpenByDefault(13)).toBe(false);
		expect(squadOpenByDefault(47)).toBe(false);
	});
});
