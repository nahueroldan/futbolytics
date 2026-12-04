import { describe, expect, it } from "vitest";
import {
	countryFromEspn,
	inchesToCm,
	kebab,
	parseBirthDate,
	parseJersey,
	playerSlug,
	positionGroup,
	poundsToKg,
} from "../../../scripts/pipeline/sources/roster-maps";

describe("unidades", () => {
	it("pulgadas a cm con redondeo", () => {
		expect(inchesToCm(72)).toBe(183); // 182,88
		expect(inchesToCm(70)).toBe(178); // 177,8
		expect(inchesToCm(79)).toBe(201); // 200,66
	});
	it("libras a kg con redondeo", () => {
		expect(poundsToKg(163)).toBe(74); // 73,94
		expect(poundsToKg(214)).toBe(97); // 97,07
	});
	it("fuera del rango de la base o invalido: null (no tumba la transaccion)", () => {
		expect(inchesToCm(40)).toBeNull(); // 102 cm
		expect(inchesToCm(95)).toBeNull(); // 241 cm
		expect(poundsToKg(50)).toBeNull(); // 23 kg
		expect(poundsToKg(400)).toBeNull();
		expect(inchesToCm(null)).toBeNull();
		expect(inchesToCm(undefined)).toBeNull();
		expect(poundsToKg(Number.NaN)).toBeNull();
	});
});

describe("dorsal", () => {
	it("1..99 como string o numero", () => {
		expect(parseJersey("30")).toBe(30);
		expect(parseJersey(9)).toBe(9);
		expect(parseJersey(" 7 ")).toBe(7);
		expect(parseJersey("99")).toBe(99);
	});
	it("0, 100+, vacio, texto o ausente: null", () => {
		for (const v of ["0", "100", "", "  ", "A", "1.5", "-3", null, undefined])
			expect(parseJersey(v)).toBeNull();
	});
});

describe("fecha de nacimiento", () => {
	const now = new Date("2026-12-04T00:00:00Z");
	it("toma el dia que informa ESPN", () => {
		expect(parseBirthDate("1987-01-29T08:00Z", now)).toBe("1987-01-29");
		expect(parseBirthDate("2009-03-20T07:00Z", now)).toBe("2009-03-20");
	});
	it("invalida o implausible: null", () => {
		expect(parseBirthDate("2002-02-31T08:00Z", now)).toBeNull();
		expect(parseBirthDate("1900-01-01T00:00Z", now)).toBeNull();
		expect(parseBirthDate("2020-01-01T00:00Z", now)).toBeNull();
		expect(parseBirthDate("nada", now)).toBeNull();
		expect(parseBirthDate(null, now)).toBeNull();
	});
});

describe("posicion", () => {
	it("G/D/M/F a GK/DEF/MID/FWD", () => {
		expect(positionGroup("G")).toBe("GK");
		expect(positionGroup("D")).toBe("DEF");
		expect(positionGroup("M")).toBe("MID");
		expect(positionGroup("F")).toBe("FWD");
		expect(positionGroup("f")).toBe("FWD");
	});
	it('"-" (Unknown), vacio o raro: null', () => {
		for (const v of ["-", "", "SUB", null, undefined])
			expect(positionGroup(v)).toBeNull();
	});
});

describe("paises", () => {
	it("abreviaturas estilo FIFA a codigo de 2 letras", () => {
		expect(countryFromEspn("ARG")).toEqual({ code: "AR", name: "Argentina" });
		expect(countryFromEspn("URU")?.code).toBe("UY");
		expect(countryFromEspn("PAR")?.code).toBe("PY");
		expect(countryFromEspn("CHI")?.code).toBe("CL");
		expect(countryFromEspn("SUI")?.code).toBe("CH");
		expect(countryFromEspn("MAS")?.code).toBe("MY");
		expect(countryFromEspn("GUA")?.code).toBe("GT");
		expect(countryFromEspn("XKX")?.code).toBe("XK");
		expect(countryFromEspn("usa")?.code).toBe("US");
	});
	it("cubre los 22 paises que aparecen en los planteles del spike", () => {
		const spike = [
			"ARG",
			"URU",
			"PAR",
			"COL",
			"CHI",
			"SYR",
			"ESP",
			"ARM",
			"ECU",
			"BOL",
			"USA",
			"BRA",
			"SVN",
			"JPN",
			"PUR",
			"ITA",
			"SUI",
			"MAS",
			"HUN",
			"XKX",
			"GUA",
			"IND",
		];
		for (const abbr of spike)
			expect(countryFromEspn(abbr)?.code, abbr).toMatch(/^[A-Z]{2}$/);
	});
	it("desconocido o ausente: null (no se inventa un pais)", () => {
		expect(countryFromEspn("ZZZ")).toBeNull();
		expect(countryFromEspn(null)).toBeNull();
		expect(countryFromEspn(undefined)).toBeNull();
	});
});

describe("slug", () => {
	it("kebab sin tildes", () => {
		expect(kebab("Álvaro Montero")).toBe("alvaro-montero");
		expect(kebab("  O'Brien -- Jr. ")).toBe("o-brien-jr");
		expect(kebab("***")).toBe("jugador");
	});
	it("nombre + id de ESPN: estable y unico", () => {
		expect(playerSlug("Javier García", "145617")).toBe("javier-garcia-145617");
		expect(playerSlug("Javier García", "1")).not.toBe(
			playerSlug("Javier García", "2"),
		);
	});
	it("respeta el largo maximo de la columna (150) conservando el id", () => {
		const slug = playerSlug("x".repeat(400), "145617");
		expect(slug.length).toBeLessThanOrEqual(150);
		expect(slug.endsWith("-145617")).toBe(true);
	});
});
