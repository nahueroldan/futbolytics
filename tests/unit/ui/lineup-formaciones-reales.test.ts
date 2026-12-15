import { describe, expect, it } from "vitest";
import {
	type LineupSlot,
	layoutFormation,
	type PitchSpot,
	perspectiveX,
	positionLabel,
	rowPositionCode,
} from "@/lib/ui/lineup-layout";
import {
	type LineupPlayer,
	normalizeLineups,
	type TeamLineup,
} from "../../../scripts/pipeline/sources/espn-lineup";
import { loadFixture } from "../pipeline/helpers";

/**
 * Capturas REALES de ESPN (summary de arg.1, 2026-12-14): `formation_place` sigue
 * la plantilla fija de cada formacion, no un orden fila por fila. Antes el
 * layout cortaba los lugares ordenados segun la formacion y, en el 4-2-3-1 de
 * River (final del Clausura, evento 401938808), dejaba a Rivero (DFC) en el
 * mediocampo y a Espindola (volante) en la defensa.
 */

/** Plantilla real de ESPN por formacion: lugares de cada fila, de atras hacia adelante. */
const ORACLE: Record<string, number[][]> = {
	"4-2-3-1": [[2, 3, 5, 6], [4, 8], [7, 10, 11], [9]],
	"4-3-3": [
		[2, 3, 5, 6],
		[4, 7, 8],
		[9, 10, 11],
	],
	"4-4-2": [
		[2, 3, 5, 6],
		[4, 7, 8, 11],
		[9, 10],
	],
	"4-4-1-1": [[2, 3, 5, 6], [4, 7, 8, 11], [10], [9]],
	"4-1-4-1": [[2, 3, 5, 6], [4], [7, 8, 10, 11], [9]],
	"4-3-1-2": [[2, 3, 5, 6], [4, 7, 11], [8], [9, 10]],
	"4-2-2-2": [
		[2, 3, 5, 6],
		[4, 8],
		[7, 11],
		[9, 10],
	],
	"5-3-2": [
		[2, 3, 4, 5, 6],
		[7, 8, 11],
		[9, 10],
	],
	"3-4-2-1": [[4, 5, 6], [2, 3, 7, 8], [10, 11], [9]],
	"3-4-3": [
		[4, 5, 6],
		[2, 3, 7, 8],
		[9, 10, 11],
	],
};

const DEF_CODES = new Set(["CD", "CD-L", "CD-R", "SW", "LB", "RB"]);
const FWD_CODES = new Set(["F", "ST", "CF", "CF-L", "CF-R", "RCF", "LCF"]);

interface Capture {
	team: string;
	formation: string | null;
	starters: LineupPlayer[];
}

function capturesOf(file: string): Capture[] {
	const raw = loadFixture<unknown>(file);
	const events = Array.isArray(raw) ? raw : [raw];
	const out: Capture[] = [];
	for (const ev of events) {
		const id = (ev as { header: { id: string } }).header.id;
		const snap = normalizeLineups(ev, id);
		const names = (ev as { rosters: { team: { displayName: string } }[] })
			.rosters;
		snap.teams.forEach((t: TeamLineup, i) => {
			out.push({
				team: names[i].team.displayName,
				formation: t.formation,
				starters: t.players.filter((p) => p.isStarter),
			});
		});
	}
	return out;
}

const slotsOf = (c: Capture): LineupSlot[] =>
	c.starters.map((p) => ({
		id: p.externalId,
		formationPlace: p.formationPlace,
		positionCode: p.positionCode,
		group: p.positionGroup,
	}));

const placeOf = (c: Capture, id: string) =>
	c.starters.find((p) => p.externalId === id)?.formationPlace ?? 0;

const nameOf = (c: Capture, id: string) =>
	c.starters.find((p) => p.externalId === id)?.shortName ?? id;

const lineByName = (c: Capture, spots: PitchSpot[]) =>
	new Map(spots.map((s) => [nameOf(c, s.id), s]));

describe("layoutFormation con la captura real de la final del Clausura (River)", () => {
	const river = capturesOf("espn-summary-2026-final-clausura.json").find(
		(c) => c.team === "River Plate",
	) as Capture;
	const spots = layoutFormation(slotsOf(river), river.formation);
	const by = lineByName(river, spots);

	it("la captura es la del 4-2-3-1 con la numeracion de ESPN", () => {
		expect(river.formation).toBe("4-2-3-1");
		expect(river.starters).toHaveLength(11);
		expect(
			river.starters.find((p) => p.shortName === "L. Rivero")?.formationPlace,
		).toBe(6);
		expect(
			river.starters.find((p) => p.shortName === "S. Espíndola")
				?.formationPlace,
		).toBe(4);
	});

	it("Rivero (DFC) queda en la defensa, no en el mediocampo", () => {
		expect(by.get("L. Rivero")?.line).toBe(1);
		expect(by.get("N. Otamendi")?.line).toBe(1);
		expect(by.get("M. Acuña")?.line).toBe(1);
		expect(by.get("G. Montiel")?.line).toBe(1);
	});

	it("doble pivote Espindola y Andrada, linea de tres y punta", () => {
		expect(by.get("S. Espíndola")?.line).toBe(2);
		expect(by.get("T. Andrada")?.line).toBe(2);
		for (const n of ["T. Galván", "Á. Correa", "T. Almada"])
			expect(by.get(n)?.line).toBe(3);
		expect(by.get("S. Driussi")?.line).toBe(4);
		expect(by.get("S. Beltrán")?.line).toBe(0);
	});

	it("de izquierda a derecha: Acuña, Rivero, Otamendi, Montiel", () => {
		const row = spots.filter((s) => s.line === 1).sort((a, b) => a.x - b.x);
		expect(row.map((s) => nameOf(river, s.id))).toEqual([
			"M. Acuña",
			"L. Rivero",
			"N. Otamendi",
			"G. Montiel",
		]);
		const three = spots.filter((s) => s.line === 3).sort((a, b) => a.x - b.x);
		expect(three.map((s) => nameOf(river, s.id))).toEqual([
			"T. Almada", // AM-L
			"Á. Correa", // AM
			"T. Galván", // AM-R
		]);
	});

	it("etiquetas: el doble pivote LM/RM se rotula MC, la linea de tres EI/MCO/ED", () => {
		const label = (name: string) => {
			const p = river.starters.find((x) => x.shortName === name);
			return positionLabel(
				rowPositionCode(p?.positionCode, by.get(name)),
				p?.positionGroup,
				"es",
			);
		};
		expect(label("L. Rivero")).toBe("DFC");
		expect(label("S. Espíndola")).toBe("MC");
		expect(label("T. Andrada")).toBe("MC");
		expect(label("T. Almada")).toBe("EI");
		expect(label("T. Galván")).toBe("ED");
		expect(label("Á. Correa")).toBe("MCO");
		expect(label("S. Driussi")).toBe("DC");
		expect(label("M. Acuña")).toBe("LI");
	});
});

describe("layoutFormation con 18 alineaciones reales de 10 formaciones", () => {
	const all = capturesOf("espn-summary-2026-formaciones.json");

	it("cubre las formaciones de la liga", () => {
		expect(new Set(all.map((c) => c.formation))).toEqual(
			new Set(Object.keys(ORACLE)),
		);
		expect(all.length).toBeGreaterThanOrEqual(18);
	});

	for (const c of all) {
		const title = `${c.team} (${c.formation})`;
		it(`${title}: cada jugador cae en la fila de la plantilla de ESPN`, () => {
			const spots = layoutFormation(slotsOf(c), c.formation);
			const tpl = ORACLE[c.formation as string];
			expect(spots).toHaveLength(11);
			expect(spots[0].line).toBe(0);
			expect(
				c.starters.find((p) => p.externalId === spots[0].id)?.positionCode,
			).toBe("G");
			for (const s of spots.slice(1)) {
				const expected = tpl.findIndex((r) => r.includes(placeOf(c, s.id))) + 1;
				expect(s.line, nameOf(c, s.id)).toBe(expected);
			}
		});

		it(`${title}: propiedades (sin DEF fuera de la fila 1, sin F en filas medias, 10 unicos, sin solapamientos)`, () => {
			const spots = layoutFormation(slotsOf(c), c.formation);
			const lines = Math.max(...spots.map((s) => s.line));
			expect(new Set(spots.map((s) => s.id)).size).toBe(11);
			expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(11);
			for (const s of spots.slice(1)) {
				const code =
					c.starters.find((p) => p.externalId === s.id)?.positionCode ?? "";
				if (DEF_CODES.has(code)) expect(s.line).toBe(1);
				if (FWD_CODES.has(code)) {
					expect(s.line).toBeGreaterThanOrEqual(lines - 1);
					expect(s.line).toBeGreaterThan(1);
				}
			}
			const counts = (c.formation as string).split("-").map(Number);
			counts.forEach((n, i) => {
				expect(spots.filter((s) => s.line === i + 1)).toHaveLength(n);
			});
			for (let line = 1; line <= lines; line++) {
				const xs = spots
					.filter((s) => s.line === line)
					.map((s) => perspectiveX(s.x, s.y))
					.sort((a, b) => a - b);
				for (let i = 1; i < xs.length; i++)
					expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(15.5);
			}
		});

		it(`${title}: lado correcto (LB/LWB y volantes izquierdos a la izquierda)`, () => {
			const spots = layoutFormation(slotsOf(c), c.formation);
			const x = (code: string) =>
				spots.find(
					(s) =>
						c.starters.find((p) => p.externalId === s.id)?.positionCode ===
						code,
				)?.x;
			const lb = x("LB");
			const rb = x("RB");
			if (lb !== undefined && rb !== undefined) expect(lb).toBeLessThan(rb);
			const cdl = x("CD-L");
			const cdr = x("CD-R");
			if (cdl !== undefined && cdr !== undefined) expect(cdl).toBeLessThan(cdr);
			const lm = x("LM");
			const rm = x("RM");
			if (lm !== undefined && rm !== undefined) expect(lm).toBeLessThan(rm);
		});
	}

	it("4-3-1-2: el codigo generico M del lugar 10 se resuelve con la plantilla (delantero)", () => {
		const c = all.find((x) => x.formation === "4-3-1-2") as Capture;
		const spots = layoutFormation(slotsOf(c), c.formation);
		const m = c.starters.find((p) => p.positionCode === "M");
		expect(m?.formationPlace).toBe(10);
		expect(spots.find((s) => s.id === m?.externalId)?.line).toBe(4);
	});
});

describe("layoutFormation: datos inconsistentes caen al respaldo por grupo", () => {
	const slot = (
		i: number,
		code: string | null,
		group: LineupSlot["group"],
	): LineupSlot => ({
		id: `p${i}`,
		formationPlace: i,
		positionCode: code,
		group,
	});

	it("formacion 4-3-3 pero 5 defensores con codigo duro: no pierde ni repite jugadores", () => {
		const slots = [
			slot(1, "G", "GK"),
			slot(2, "RB", "DEF"),
			slot(3, "LB", "DEF"),
			slot(4, "CD", "DEF"),
			slot(5, "CD-R", "DEF"),
			slot(6, "CD-L", "DEF"),
			slot(7, "CM", "MID"),
			slot(8, "CM-R", "MID"),
			slot(9, "CM-L", "MID"),
			slot(10, "F", "FWD"),
			slot(11, "CF-R", "FWD"),
		];
		const spots = layoutFormation(slots, "4-3-3");
		expect(spots).toHaveLength(11);
		expect(new Set(spots.map((s) => s.id)).size).toBe(11);
		expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(11);
		// Respaldo por grupo: los 5 defensores quedan juntos en la fila 1.
		for (const id of ["p2", "p3", "p4", "p5", "p6"])
			expect(spots.find((s) => s.id === id)?.line).toBe(1);
	});

	it("delantero puro en la primera fila de la plantilla: usa el grupo", () => {
		const slots = [
			slot(1, "G", "GK"),
			slot(2, "F", "FWD"),
			slot(3, "LB", "DEF"),
			slot(4, "LM", "MID"),
			slot(5, "CD-R", "DEF"),
			slot(6, "CD-L", "DEF"),
			slot(7, "AM-R", "MID"),
			slot(8, "RM", "MID"),
			slot(9, "RB", "DEF"),
			slot(10, "AM", "MID"),
			slot(11, "AM-L", "MID"),
		];
		const spots = layoutFormation(slots, "4-2-3-1");
		expect(new Set(spots.map((s) => s.id)).size).toBe(11);
		expect(spots.find((s) => s.id === "p2")?.line).toBeGreaterThan(1);
		for (const id of ["p3", "p5", "p6", "p9"])
			expect(spots.find((s) => s.id === id)?.line).toBe(1);
	});

	it("lugares repetidos o faltantes: no rompe y devuelve los 11", () => {
		const slots = [
			slot(1, "G", "GK"),
			slot(2, "RB", "DEF"),
			slot(2, "LB", "DEF"),
			slot(5, "CD-R", "DEF"),
			slot(6, "CD-L", "DEF"),
			slot(4, "LM", "MID"),
			slot(8, "RM", "MID"),
			slot(7, "AM-R", "MID"),
			slot(10, "AM", "MID"),
			slot(11, "AM-L", "MID"),
			slot(9, "F", "FWD"),
		].map((s, i) => ({ ...s, id: `p${i + 1}` }));
		const spots = layoutFormation(slots, "4-2-3-1");
		expect(spots).toHaveLength(11);
		expect(new Set(spots.map((s) => s.id)).size).toBe(11);
		expect(spots.filter((s) => s.line === 1)).toHaveLength(4);
	});

	it("formacion conocida con codigos tipicos pero sin lugares: ordena por codigo", () => {
		const specs: [string, LineupSlot["group"]][] = [
			["G", "GK"],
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
		];
		const slots = specs.map(([code, group], i) => ({
			id: `p${i + 1}`,
			formationPlace: null,
			positionCode: code,
			group,
		}));
		const spots = layoutFormation(slots, "4-2-3-1");
		const lines = [1, 2, 3, 4].map(
			(l) => spots.filter((s) => s.line === l).length,
		);
		expect(lines).toEqual([4, 2, 3, 1]);
		expect(spots.find((s) => s.id === "p11")?.line).toBe(4);
	});
});

describe("rowPositionCode: la etiqueta sigue a la fila", () => {
	const ctx = (line: number, lines: number, size: number, back: number) => ({
		line,
		lines,
		size,
		back,
	});

	it("LM/RM en el doble pivote (4-2-3-1, 4-2-2-2) o en una fila de tres: MC", () => {
		expect(rowPositionCode("LM", ctx(2, 4, 2, 4))).toBe("CM");
		expect(rowPositionCode("RM", ctx(2, 4, 2, 4))).toBe("CM");
		expect(rowPositionCode("LM", ctx(2, 3, 3, 4))).toBe("CM"); // 4-3-3
		expect(
			positionLabel(rowPositionCode("RM", ctx(2, 4, 2, 4)), "MID", "es"),
		).toBe("MC");
		expect(
			positionLabel(rowPositionCode("RM", ctx(2, 4, 2, 4)), "MID", "en"),
		).toBe("CM");
	});

	it("LM/RM en una fila de 4 o mas con cuatro atras: siguen siendo EI/ED", () => {
		expect(rowPositionCode("LM", ctx(2, 3, 4, 4))).toBe("LM"); // 4-4-2
		expect(rowPositionCode("RM", ctx(2, 4, 4, 4))).toBe("RM"); // 4-4-1-1
		expect(
			positionLabel(rowPositionCode("RM", ctx(2, 3, 4, 4)), "MID", "es"),
		).toBe("ED");
	});

	it("LM/RM en una linea de tres atras: carrileros (LI/LD)", () => {
		expect(rowPositionCode("LM", ctx(2, 4, 4, 3))).toBe("LWB");
		expect(rowPositionCode("RM", ctx(2, 3, 5, 3))).toBe("RWB");
		expect(
			positionLabel(rowPositionCode("LM", ctx(2, 4, 4, 3)), "MID", "es"),
		).toBe("LI");
	});

	it("AM-L/AM-R de la linea de tres y el resto de los codigos no cambian", () => {
		expect(rowPositionCode("AM-L", ctx(3, 4, 3, 4))).toBe("AM-L");
		expect(rowPositionCode("AM", ctx(3, 4, 3, 4))).toBe("AM");
		expect(rowPositionCode("CD-L", ctx(1, 4, 4, 4))).toBe("CD-L");
		expect(rowPositionCode("LM", ctx(3, 4, 3, 4))).toBe("LM"); // fila alta: conserva
		expect(rowPositionCode("LM", ctx(4, 4, 1, 4))).toBe("LM");
	});

	it("sin codigo o sin contexto conserva el dato", () => {
		expect(rowPositionCode(null, ctx(2, 4, 2, 4))).toBeNull();
		expect(rowPositionCode(" lm ", null)).toBe("LM");
		expect(rowPositionCode("", undefined)).toBeNull();
	});
});
