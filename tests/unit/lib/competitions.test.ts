import { describe, expect, it } from "vitest";
import {
	COMPETITION_COOKIE,
	COMPETITIONS,
	competitionKey,
	competitionKeyOfLeague,
	DEFAULT_COMPETITION_KEY,
	getCompetition,
	getCompetitionByKey,
	getCompetitions,
	getDefaultCountry,
	getLiveCountries,
	parseSelection,
	readCompetitionCookie,
	regionsFromAcceptLanguage,
	routeCompetition,
	serializeCompetitionCookie,
	serializeSelection,
	usesCupLayout,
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

describe("catalogo de competencias", () => {
	it("(scope, slug) son unicos y el scope es valido", () => {
		const keys = COMPETITIONS.map(competitionKey);
		expect(new Set(keys).size).toBe(keys.length);
		for (const c of COMPETITIONS) expect(c.scope).toMatch(/^[a-z]{2,12}$/);
	});

	it("la zona horaria es valida para Intl.DateTimeFormat", () => {
		for (const c of COMPETITIONS)
			expect(
				() => new Intl.DateTimeFormat("es", { timeZone: c.timeZone }),
			).not.toThrow();
	});

	it("cada competencia tiene secciones habilitadas, etiqueta de zona y estado", () => {
		for (const c of COMPETITIONS) {
			expect(c.sections.length).toBeGreaterThan(0);
			expect(c.timeZoneLabel.es).not.toBe("");
			expect(c.timeZoneLabel.en).not.toBe("");
			expect(["live", "preview"]).toContain(c.status);
			expect(c.leagueSlug).not.toBe("");
		}
	});

	it("la clave por defecto es la LPF y resuelve; una clave desconocida da null", () => {
		expect(DEFAULT_COMPETITION_KEY).toBe("ar/liga-profesional");
		const lpf = getCompetitionByKey(DEFAULT_COMPETITION_KEY);
		expect(lpf?.leagueSlug).toBe("liga-profesional");
		expect(lpf?.status).toBe("live");
		expect(lpf && competitionKey(lpf)).toBe(DEFAULT_COMPETITION_KEY);
		expect(getCompetitionByKey("ar/no-existe")).toBeNull();
		expect(getCompetitionByKey("xx/liga-profesional")).toBeNull();
		expect(getCompetitionByKey("")).toBeNull();
		expect(getCompetitionByKey(null)).toBeNull();
	});
});

describe("Copa Libertadores en el catalogo", () => {
	const lib = getCompetitionByKey("conmebol/libertadores");

	it("esta en el catalogo como copa internacional, sin promedios", () => {
		expect(lib).not.toBeNull();
		expect(lib?.format).toBe("cup");
		expect(lib?.country).toBe("CONMEBOL");
		expect(lib?.scope).toBe("conmebol");
		expect(lib?.leagueSlug).toBe("conmebol-libertadores");
		expect(lib?.sections).toEqual(["tablas", "fixture", "llaves", "equipos"]);
		expect(lib?.groupQualifiers).toBe(2);
		expect(lib?.timeZone).toBe("America/Argentina/Buenos_Aires");
	});

	it("la LPF sigue siendo una liga con sus cuatro secciones", () => {
		const lpf = getCompetitionByKey(DEFAULT_COMPETITION_KEY);
		expect(lpf?.format).toBe("league");
		expect(lpf?.sections).toEqual([
			"tablas",
			"fixture",
			"llaves",
			"promedios",
			"equipos",
		]);
	});

	it("el logo existe como archivo del sitio", () => {
		expect(lib?.logo).toMatch(/^\/competitions\/.+\.(svg|webp|png)$/);
	});

	it("la deteccion de pais nunca elige CONMEBOL (no es un pais)", () => {
		for (const al of ["es-CO", "pt-BR", "es-AR", "CONMEBOL", "en-CONMEBOL"])
			expect(getDefaultCountry({ acceptLanguage: al, ipCountry: "CO" })).toBe(
				"AR",
			);
		expect(getDefaultCountry({ ipCountry: "CONMEBOL" })).toBe("AR");
	});

	it("preview no se elige ni se sirve; live si (la cookie, el selector y las rutas)", () => {
		const live = lib?.status === "live";
		expect(getCompetition("CONMEBOL", "libertadores") !== null).toBe(live);
		expect(parseSelection("CONMEBOL.libertadores") !== null).toBe(live);
		expect(getLiveCountries().some((c) => c.code === "CONMEBOL")).toBe(live);
		expect(
			routeCompetition("conmebol", "libertadores", "tablas") !== null,
		).toBe(live);
		// La LPF siempre esta, y es la primera.
		expect(getLiveCountries()[0].code).toBe("AR");
	});

	it("la clave sale de (scope, slug de la liga), que no es el slug del catalogo", () => {
		expect(competitionKeyOfLeague("conmebol", "conmebol-libertadores")).toBe(
			"conmebol/libertadores",
		);
		expect(competitionKeyOfLeague("ar", "liga-profesional")).toBe(
			"ar/liga-profesional",
		);
		// Una liga fuera del catalogo conserva su (scope, slug).
		expect(competitionKeyOfLeague("zz", "copa-falsa")).toBe("zz/copa-falsa");
	});

	it("rutas: la copa no habilita promedios", () => {
		expect(
			routeCompetition("conmebol", "libertadores", "promedios"),
		).toBeNull();
	});
});

describe("formato division", () => {
	it("usa las vistas de copa; la liga no", () => {
		expect(usesCupLayout({ format: "league" })).toBe(false);
		expect(usesCupLayout({ format: "cup" })).toBe(true);
		expect(usesCupLayout({ format: "division" })).toBe(true);
	});
	it("solo las divisiones y copas argentinas declaran bracketPhases y stageOffsets; solo las divisiones son division", () => {
		const conOffsets = COMPETITIONS.filter((c) => c.stageOffsets).map(
			(c) => `${c.scope}/${c.slug}`,
		);
		expect(conOffsets).toEqual([
			"ar/primera-nacional",
			"ar/primera-b",
			"ar/copa-argentina",
			"ar/supercopa-argentina",
			"ar/trofeo-de-campeones",
		]);
		const divisiones = COMPETITIONS.filter((c) => c.format === "division").map(
			(c) => `${c.scope}/${c.slug}`,
		);
		expect(divisiones).toEqual(["ar/primera-nacional", "ar/primera-b"]);
	});
});
