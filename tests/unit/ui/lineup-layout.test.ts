import { describe, expect, it } from "vitest";
import {
	CARD_MIN_SCALE,
	cardScale,
	type LineupSlot,
	layoutFormation,
	NAME_MIN_STRETCH,
	nameStretch,
	PITCH_TOP_WIDTH,
	type PitchSpot,
	parseFormation,
	perspectiveWidth,
	perspectiveX,
	playerInitials,
	positionLabel,
	sideWeight,
} from "@/lib/ui/lineup-layout";
import type { PositionGroup } from "@/lib/ui/squad";

type Spec = [code: string, group: PositionGroup];

/** Arma 11 titulares con formation_place 1..11 en el orden dado (arquero primero). */
function slots(specs: Spec[]): LineupSlot[] {
	return specs.map(([code, group], i) => ({
		id: `p${i + 1}`,
		formationPlace: i + 1,
		positionCode: code,
		group,
	}));
}

const GK: Spec = ["G", "GK"];

// Formaciones reales de la liga, con los codigos finos de ESPN.
const FORMATIONS: Record<string, Spec[]> = {
	"4-2-3-1": [
		GK,
		["RB", "DEF"],
		["CD-R", "DEF"],
		["CD-L", "DEF"],
		["LB", "DEF"],
		["CM-R", "MID"],
		["CM-L", "MID"],
		["AM-R", "MID"],
		["AM", "MID"],
		["AM-L", "MID"],
		["F", "FWD"],
	],
	"4-3-3": [
		GK,
		["RB", "DEF"],
		["CD-R", "DEF"],
		["CD-L", "DEF"],
		["LB", "DEF"],
		["CM-R", "MID"],
		["DM", "MID"],
		["CM-L", "MID"],
		["RM", "FWD"],
		["CF-R", "FWD"],
		["LM", "FWD"],
	],
	"3-5-2": [
		GK,
		["CD-R", "DEF"],
		["CD", "DEF"],
		["CD-L", "DEF"],
		["RM", "MID"],
		["CM-R", "MID"],
		["DM", "MID"],
		["CM-L", "MID"],
		["LM", "MID"],
		["CF-R", "FWD"],
		["CF-L", "FWD"],
	],
	"4-4-2": [
		GK,
		["RB", "DEF"],
		["CD-R", "DEF"],
		["CD-L", "DEF"],
		["LB", "DEF"],
		["RM", "MID"],
		["CM-R", "MID"],
		["CM-L", "MID"],
		["LM", "MID"],
		["CF-R", "FWD"],
		["CF-L", "FWD"],
	],
	"4-2-2-2": [
		GK,
		["RB", "DEF"],
		["CD-R", "DEF"],
		["CD-L", "DEF"],
		["LB", "DEF"],
		["DM", "MID"],
		["DM", "MID"],
		["AM-R", "MID"],
		["AM-L", "MID"],
		["CF-R", "FWD"],
		["CF-L", "FWD"],
	],
	"5-3-2": [
		GK,
		["RB", "DEF"],
		["CD-R", "DEF"],
		["CD", "DEF"],
		["CD-L", "DEF"],
		["LB", "DEF"],
		["CM-R", "MID"],
		["CM", "MID"],
		["CM-L", "MID"],
		["CF-R", "FWD"],
		["CF-L", "FWD"],
	],
};

function check(formation: string, specs: Spec[]): PitchSpot[] {
	const spots = layoutFormation(slots(specs), formation);
	// 11 lugares distintos dentro de la cancha, sin superposicion.
	expect(spots).toHaveLength(11);
	expect(new Set(spots.map((s) => s.id)).size).toBe(11);
	expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(11);
	for (const s of spots) {
		expect(s.x).toBeGreaterThanOrEqual(8);
		expect(s.x).toBeLessThanOrEqual(92);
		expect(s.y).toBeGreaterThanOrEqual(8);
		expect(s.y).toBeLessThanOrEqual(92);
	}
	return spots;
}

const at = (spots: PitchSpot[], id: string): PitchSpot => {
	const s = spots.find((x) => x.id === id);
	if (!s) throw new Error(`falta ${id}`);
	return s;
};

describe("layoutFormation con las formaciones de la liga", () => {
	for (const [formation, specs] of Object.entries(FORMATIONS)) {
		it(`${formation}: arquero abajo, filas segun la formacion`, () => {
			const spots = check(formation, specs);
			const lines = formation.split("-").map(Number);
			expect(spots[0].id).toBe("p1");
			expect(spots[0]).toMatchObject({ x: 50, line: 0 });
			expect(spots[0].y).toBe(Math.max(...spots.map((s) => s.y)));
			lines.forEach((n, i) => {
				expect(spots.filter((s) => s.line === i + 1)).toHaveLength(n);
			});
			// Las filas suben (y baja) hacia el ataque.
			const ys = lines.map((_, i) => at(spots, firstOfLine(spots, i + 1)).y);
			for (let i = 1; i < ys.length; i++) {
				expect(ys[i]).toBeLessThan(ys[i - 1]);
			}
		});
	}

	it("4-2-3-1: lados por codigo y la mediapunta al centro", () => {
		const spots = check("4-2-3-1", FORMATIONS["4-2-3-1"]);
		// p5 = LB, p4 = CD-L, p3 = CD-R, p2 = RB
		expect(at(spots, "p5").x).toBeLessThan(at(spots, "p4").x);
		expect(at(spots, "p4").x).toBeLessThan(at(spots, "p3").x);
		expect(at(spots, "p3").x).toBeLessThan(at(spots, "p2").x);
		// p10 = AM-L, p9 = AM, p8 = AM-R
		expect(at(spots, "p10").x).toBeLessThan(at(spots, "p9").x);
		expect(at(spots, "p9").x).toBeLessThan(at(spots, "p8").x);
		expect(at(spots, "p9").x).toBe(50);
		expect(at(spots, "p11")).toMatchObject({ x: 50, line: 4 });
	});

	it("3-5-2: los abiertos quedan en los extremos de la fila de 5", () => {
		const spots = check("3-5-2", FORMATIONS["3-5-2"]);
		const row = spots.filter((s) => s.line === 2).sort((a, b) => a.x - b.x);
		expect(row[0].id).toBe("p9"); // LM
		expect(row[4].id).toBe("p5"); // RM
	});

	it("respeta el orden de lectura: arquero y cada fila de izquierda a derecha", () => {
		const spots = check("4-4-2", FORMATIONS["4-4-2"]);
		for (let i = 1; i < spots.length; i++) {
			const a = spots[i - 1];
			const b = spots[i];
			if (a.line === b.line) expect(b.x).toBeGreaterThan(a.x);
			else expect(b.line).toBe(a.line + 1);
		}
	});
});

function firstOfLine(spots: PitchSpot[], line: number): string {
	const s = spots.find((x) => x.line === line);
	if (!s) throw new Error(`sin fila ${line}`);
	return s.id;
}

describe("layoutFormation: respaldo", () => {
	it("formacion rara (3-3-3-1) igual distribuye los 11 en 4 filas", () => {
		const specs: Spec[] = [
			GK,
			["CD-R", "DEF"],
			["CD", "DEF"],
			["CD-L", "DEF"],
			["CM-R", "MID"],
			["CM", "MID"],
			["CM-L", "MID"],
			["AM-R", "MID"],
			["AM", "MID"],
			["AM-L", "MID"],
			["F", "FWD"],
		];
		const spots = check("3-3-3-1", specs);
		expect(spots.filter((s) => s.line > 0).map((s) => s.line)).toEqual([
			1, 1, 1, 2, 2, 2, 3, 3, 3, 4,
		]);
	});

	it("formacion que no suma 10 (4-4-3) usa los grupos de posicion", () => {
		const spots = check("4-4-3", FORMATIONS["4-3-3"]);
		const counts = [1, 2, 3].map(
			(l) => spots.filter((s) => s.line === l).length,
		);
		// Grupos de la alineacion 4-3-3: 4 DEF, 3 MID, 3 FWD.
		expect(counts).toEqual([4, 3, 3]);
	});

	it("sin formacion (null) o invalida usa los grupos", () => {
		expect(layoutFormation(slots(FORMATIONS["4-4-2"]), null)).toHaveLength(11);
		expect(layoutFormation(slots(FORMATIONS["4-4-2"]), "abc")).toHaveLength(11);
		const spots = check("", FORMATIONS["4-4-2"]);
		expect(spots.filter((s) => s.line > 0)).toHaveLength(10);
	});

	it("menos de 11 titulares: no revienta y no repite lugares", () => {
		const spots = layoutFormation(
			slots(FORMATIONS["4-4-2"]).slice(0, 8),
			"4-4-2",
		);
		expect(spots).toHaveLength(8);
		expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(8);
		expect(layoutFormation([], "4-4-2")).toEqual([]);
	});

	it("sin codigos finos (solo formation_place) respeta el orden de lugar de izquierda a derecha", () => {
		const bare: LineupSlot[] = Array.from({ length: 11 }, (_, i) => ({
			id: `p${i + 1}`,
			formationPlace: i + 1,
			positionCode: null,
			group: i === 0 ? "GK" : null,
		}));
		const spots = layoutFormation(bare, "4-3-3");
		expect(spots).toHaveLength(11);
		const defs = spots.filter((s) => s.line === 1);
		expect(defs.map((s) => s.id)).toEqual(["p2", "p3", "p4", "p5"]);
		expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(11);
	});

	it("sin formation_place ni grupo usa el orden de entrada", () => {
		const bare: LineupSlot[] = Array.from({ length: 11 }, (_, i) => ({
			id: `p${i + 1}`,
			formationPlace: null,
			positionCode: i === 0 ? "G" : null,
			group: null,
		}));
		expect(layoutFormation(bare, "4-4-2")).toHaveLength(11);
	});
});

describe("parseFormation / sideWeight / positionLabel", () => {
	it("parseFormation", () => {
		expect(parseFormation("4-2-3-1")).toEqual([4, 2, 3, 1]);
		expect(parseFormation("3-5-2")).toEqual([3, 5, 2]);
		expect(parseFormation("4")).toBeNull();
		expect(parseFormation("4-0-6")).toBeNull();
		expect(parseFormation(null)).toBeNull();
		expect(parseFormation("a-b")).toBeNull();
	});
	it("sideWeight: abiertos pesan mas que los centrales con lado", () => {
		expect(sideWeight("LB")).toBe(-2);
		expect(sideWeight("RM")).toBe(2);
		expect(sideWeight("CD-L")).toBe(-1);
		expect(sideWeight("CM-R")).toBe(1);
		expect(sideWeight("RCF")).toBe(1);
		expect(sideWeight("AM")).toBe(0);
		expect(sideWeight("G")).toBe(0);
		expect(sideWeight(null)).toBe(0);
	});
	it("positionLabel: fina, por grupo o —", () => {
		expect(positionLabel("G", "GK", "es")).toBe("ARQ");
		expect(positionLabel("LB", "DEF", "es")).toBe("LI");
		expect(positionLabel("RB", "DEF", "es")).toBe("LD");
		expect(positionLabel("CD-L", "DEF", "es")).toBe("DFC");
		expect(positionLabel("DM", "MID", "es")).toBe("MCD");
		expect(positionLabel("CM-R", "MID", "es")).toBe("MC");
		expect(positionLabel("AM", "MID", "es")).toBe("MCO");
		expect(positionLabel("AM-L", "MID", "es")).toBe("EI");
		expect(positionLabel("RM", "MID", "es")).toBe("ED");
		expect(positionLabel("CF-L", "FWD", "es")).toBe("DC");
		expect(positionLabel("F", "FWD", "en")).toBe("ST");
		expect(positionLabel("ZZ", "MID", "es")).toBe("MED");
		expect(positionLabel(null, "FWD", "en")).toBe("FWD");
		expect(positionLabel(null, null, "es")).toBe("—");
	});
});

describe("perspectiva de la cancha", () => {
	it("el ancho va del tope (arriba) a 1 (abajo) y crece con y", () => {
		expect(perspectiveWidth(0)).toBe(PITCH_TOP_WIDTH);
		expect(perspectiveWidth(100)).toBe(1);
		expect(perspectiveWidth(-20)).toBe(PITCH_TOP_WIDTH);
		expect(perspectiveWidth(140)).toBe(1);
		expect(perspectiveWidth(60)).toBeGreaterThan(perspectiveWidth(30));
	});

	it("las cartas lejanas son mas chicas, pero no menos que el minimo", () => {
		expect(cardScale(0)).toBe(CARD_MIN_SCALE);
		expect(cardScale(100)).toBe(1);
		expect(cardScale(12)).toBeLessThan(cardScale(89));
		expect(cardScale(12)).toBeGreaterThanOrEqual(0.8);
	});

	it("perspectiveX acerca al centro arriba y no mueve el centro", () => {
		expect(perspectiveX(50, 10)).toBe(50);
		expect(perspectiveX(10, 12)).toBeGreaterThan(10);
		expect(perspectiveX(10, 12)).toBeGreaterThan(perspectiveX(10, 72));
		expect(perspectiveX(90, 12) + perspectiveX(10, 12)).toBeCloseTo(100, 1);
	});

	for (const [formation, specs] of Object.entries(FORMATIONS)) {
		it(`${formation}: tras la perspectiva ninguna carta pisa a la vecina`, () => {
			const spots = layoutFormation(slots(specs), formation);
			const rows = new Map<number, number[]>();
			for (const s of spots) {
				const xs = rows.get(s.line) ?? [];
				xs.push(perspectiveX(s.x, s.y));
				rows.set(s.line, xs);
			}
			for (const xs of rows.values()) {
				xs.sort((a, b) => a - b);
				for (let i = 1; i < xs.length; i++) {
					// Una carta mide ~15% del ancho de la cancha (3,9rem sobre ~375px, a escala 1).
					expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(15.5);
				}
			}
		});
	}
});

describe("nameStretch", () => {
	it("apellidos cortos van a ancho normal", () => {
		expect(nameStretch("Lozano")).toBe(100);
		expect(nameStretch("Paredes")).toBe(91);
	});
	it("las palabras largas se condensan, nunca bajan del minimo", () => {
		expect(nameStretch("Ascacibar")).toBe(71);
		expect(nameStretch("Breitenbruch")).toBe(NAME_MIN_STRETCH);
	});
	it("nombres largos cuentan el total de letras", () => {
		expect(nameStretch("Juan Camilo Chala Castillo")).toBe(NAME_MIN_STRETCH);
		const s = nameStretch("Pedro Silva Torrejón");
		expect(s).toBeLessThan(100);
		expect(s).toBeGreaterThanOrEqual(NAME_MIN_STRETCH);
	});
	it("vacio no rompe", () => {
		expect(nameStretch("")).toBe(100);
	});
});

describe("playerInitials", () => {
	it("toma la primera letra del nombre y de la ultima palabra", () => {
		expect(playerInitials("Edinson Cavani")).toBe("EC");
		expect(playerInitials("Juan Román Riquelme")).toBe("JR");
		expect(playerInitials("Ángel di María")).toBe("ÁM");
	});

	it("una sola palabra: sus dos primeras letras; sin letras, ?", () => {
		expect(playerInitials("Pitu")).toBe("PI");
		expect(playerInitials("  ")).toBe("?");
		expect(playerInitials("123")).toBe("?");
	});
});
