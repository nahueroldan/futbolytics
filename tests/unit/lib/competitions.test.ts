import { describe, expect, it } from "vitest";
import {
	COMPETITION_COOKIE,
	getCompetition,
	getCompetitions,
	getDefaultCountry,
	parseSelection,
	readCompetitionCookie,
	regionsFromAcceptLanguage,
	serializeCompetitionCookie,
	serializeSelection,
} from "@/lib/competitions";

describe("regionsFromAcceptLanguage", () => {
	it("extrae la region y respeta el orden por q", () => {
		expect(regionsFromAcceptLanguage("es-AR,es;q=0.9,en-US;q=0.8")).toEqual([
			"AR",
			"US",
		]);
		expect(regionsFromAcceptLanguage("en;q=0.5,es-ar;q=0.9")).toEqual(["AR"]);
		expect(regionsFromAcceptLanguage("en-US;q=0.4, es-UY;q=0.8")).toEqual([
			"UY",
			"US",
		]);
	});
	it("ignora etiquetas sin region, q=0 y basura", () => {
		expect(regionsFromAcceptLanguage("es,en")).toEqual([]);
		expect(regionsFromAcceptLanguage("es-AR;q=0")).toEqual([]);
		expect(regionsFromAcceptLanguage("*")).toEqual([]);
		expect(regionsFromAcceptLanguage("")).toEqual([]);
		expect(regionsFromAcceptLanguage(null)).toEqual([]);
	});
});

describe("getDefaultCountry", () => {
	it("prioriza la region del Accept-Language", () => {
		expect(
			getDefaultCountry({ acceptLanguage: "es-AR,es;q=0.9", ipCountry: "BR" }),
		).toBe("AR");
	});
	it("usa el pais por IP si el idioma no trae region soportada", () => {
		expect(getDefaultCountry({ acceptLanguage: "en", ipCountry: "AR" })).toBe(
			"AR",
		);
		expect(
			getDefaultCountry({ acceptLanguage: "en-US", ipCountry: "ar" }),
		).toBe("AR");
	});
	it("cae a AR si el pais no tiene competencias o no se detecta", () => {
		expect(
			getDefaultCountry({ acceptLanguage: "pt-BR", ipCountry: "BR" }),
		).toBe("AR");
		expect(getDefaultCountry({})).toBe("AR");
		expect(getDefaultCountry({ acceptLanguage: null, ipCountry: null })).toBe(
			"AR",
		);
		expect(getDefaultCountry({ ipCountry: "XX" })).toBe("AR");
	});
});

describe("getCompetition", () => {
	it("encuentra la Liga Profesional de AR", () => {
		const c = getCompetition("AR", "liga-profesional");
		expect(c?.name.es).toBe("Liga Profesional");
		expect(c?.logo).toBe("/competitions/ar-liga-profesional.webp");
		expect(getCompetition("ar", "liga-profesional")).toBe(c);
	});
	it("devuelve null si no existe", () => {
		expect(getCompetition("AR", "copa")).toBeNull();
		expect(getCompetition("BR", "liga-profesional")).toBeNull();
		expect(getCompetitions("BR")).toEqual([]);
	});
});

describe("cookie fb_comp", () => {
	const sel = { country: "AR", competition: "liga-profesional" } as const;
	it("serializa y parsea la seleccion", () => {
		expect(serializeSelection(sel)).toBe("AR.liga-profesional");
		expect(parseSelection("AR.liga-profesional")).toEqual(sel);
	});
	it("rechaza valores desconocidos o mal formados", () => {
		for (const raw of [
			"",
			null,
			undefined,
			"AR",
			"AR.copa",
			"BR.liga-profesional",
			"AR.liga-profesional.x",
			"<script>",
		]) {
			expect(parseSelection(raw)).toBeNull();
		}
	});
	it("arma Set-Cookie con SameSite=Lax y 1 ano", () => {
		const c = serializeCompetitionCookie(sel);
		expect(c).toBe(
			`${COMPETITION_COOKIE}=AR.liga-profesional; Path=/; Max-Age=31536000; SameSite=Lax`,
		);
		expect(serializeCompetitionCookie(sel, { secure: true })).toMatch(
			/; Secure$/,
		);
	});
	it("lee la cookie de document.cookie", () => {
		expect(
			readCompetitionCookie("a=1; fb_comp=AR.liga-profesional; b=2"),
		).toEqual(sel);
		expect(readCompetitionCookie("a=1")).toBeNull();
		expect(readCompetitionCookie("fb_comp=zzz")).toBeNull();
		expect(readCompetitionCookie("")).toBeNull();
	});
});
