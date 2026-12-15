import { describe, expect, it } from "vitest";
import {
	COMPETITION_SECTIONS,
	COMPETITIONS,
	type Competition,
	competitionFromPathname,
	competitionRootRedirect,
	compHomeHref,
	compHref,
	getLiveCompetitions,
	LEGACY_REDIRECT_STATUS,
	legacyRedirects,
	routeCompetition,
	stripCompetitionPrefix,
} from "@/lib/competitions";

const LPF = COMPETITIONS[0];
const PREVIEW: Competition = {
	...LPF,
	slug: "copa-falsa",
	scope: "zz",
	status: "preview",
};
const SIN_PROMEDIOS: Competition = {
	...LPF,
	slug: "copa-viva",
	scope: "zz",
	sections: ["tablas", "fixture"],
};
const CATALOG = [LPF, PREVIEW, SIN_PROMEDIOS];

describe("compHref", () => {
	it("arma la ruta de una seccion sin idioma", () => {
		expect(compHref("ar/liga-profesional", "tablas")).toBe(
			"/ar/liga-profesional/tablas",
		);
		expect(compHref("ar/liga-profesional", "promedios")).toBe(
			"/ar/liga-profesional/promedios",
		);
	});
	it("agrega segmentos y numeros, e ignora los vacios", () => {
		expect(compHref("ar/liga-profesional", "fixture", "apertura", 3)).toBe(
			"/ar/liga-profesional/fixture/apertura/3",
		);
		expect(
			compHref("ar/liga-profesional", "fixture", "dia", "2026-01-20"),
		).toBe("/ar/liga-profesional/fixture/dia/2026-01-20");
		expect(
			compHref("ar/liga-profesional", "tablas", "apertura", null, undefined),
		).toBe("/ar/liga-profesional/tablas/apertura");
		expect(compHref("ar/liga-profesional", "tablas", "")).toBe(
			"/ar/liga-profesional/tablas",
		);
	});
});

describe("routeCompetition", () => {
	it("resuelve una competencia live y la seccion que habilita", () => {
		expect(routeCompetition("ar", "liga-profesional")?.slug).toBe(
			"liga-profesional",
		);
		for (const s of COMPETITION_SECTIONS) {
			expect(routeCompetition("ar", "liga-profesional", s)).not.toBeNull();
		}
	});
	it("da null para inexistentes, scope o comp vacios", () => {
		expect(routeCompetition("xx", "nada")).toBeNull();
		expect(routeCompetition("ar", "nada")).toBeNull();
		expect(routeCompetition("xx", "liga-profesional")).toBeNull();
		expect(routeCompetition("", "liga-profesional")).toBeNull();
		expect(routeCompetition("ar", undefined)).toBeNull();
	});
	it("una competencia en preview no se sirve", () => {
		expect(routeCompetition("zz", "copa-falsa", undefined, CATALOG)).toBeNull();
		expect(
			routeCompetition("zz", "copa-viva", undefined, CATALOG),
		).not.toBeNull();
	});
	it("exige que la competencia habilite la seccion", () => {
		expect(
			routeCompetition("zz", "copa-viva", "tablas", CATALOG),
		).not.toBeNull();
		expect(
			routeCompetition("zz", "copa-viva", "promedios", CATALOG),
		).toBeNull();
	});
});

describe("getLiveCompetitions", () => {
	it("excluye las preview", () => {
		expect(getLiveCompetitions(CATALOG).map((c) => c.slug)).toEqual([
			"liga-profesional",
			"copa-viva",
		]);
		expect(getLiveCompetitions().every((c) => c.status === "live")).toBe(true);
	});
});

describe("stripCompetitionPrefix y competitionFromPathname", () => {
	it("quita /{scope}/{comp} solo si es del catalogo", () => {
		expect(stripCompetitionPrefix("/ar/liga-profesional/tablas")).toBe(
			"/tablas",
		);
		expect(stripCompetitionPrefix("/ar/liga-profesional/fixture/dia/x")).toBe(
			"/fixture/dia/x",
		);
		expect(stripCompetitionPrefix("/ar/liga-profesional")).toBe("/");
		expect(stripCompetitionPrefix("/equipos/river")).toBe("/equipos/river");
		expect(stripCompetitionPrefix("/xx/nada/tablas")).toBe("/xx/nada/tablas");
		expect(stripCompetitionPrefix("/")).toBe("/");
		expect(stripCompetitionPrefix("/tablas")).toBe("/tablas");
	});
	it("encuentra la competencia de una ruta", () => {
		expect(competitionFromPathname("/ar/liga-profesional/tablas")?.slug).toBe(
			"liga-profesional",
		);
		expect(competitionFromPathname("/equipos/river")).toBeNull();
		expect(competitionFromPathname("/")).toBeNull();
	});
});

describe("legacyRedirects", () => {
	const rules = legacyRedirects();

	it("es temporal (307) durante las primeras 72 h", () => {
		// Al pasar a 301 (un PR de una linea) se actualiza este valor a proposito.
		expect(LEGACY_REDIRECT_STATUS).toBe(307);
		expect(rules.every((r) => r.statusCode === LEGACY_REDIRECT_STATUS)).toBe(
			true,
		);
	});
	it("cubre las 4 secciones, con y sin subruta", () => {
		expect(rules).toHaveLength(COMPETITION_SECTIONS.length * 2);
		for (const sec of ["tablas", "fixture", "llaves", "promedios"]) {
			expect(rules).toContainEqual({
				source: `/:locale(es|en)/${sec}`,
				destination: `/:locale/ar/liga-profesional/${sec}`,
				statusCode: 307,
			});
			expect(rules).toContainEqual({
				source: `/:locale(es|en)/${sec}/:path*`,
				destination: `/:locale/ar/liga-profesional/${sec}/:path*`,
				statusCode: 307,
			});
		}
	});
	it("no toca equipos ni estadisticas", () => {
		expect(rules.some((r) => /equipos|estadisticas/.test(r.source))).toBe(
			false,
		);
	});
});

describe("competitionRootRedirect", () => {
	it("la raiz de la competencia por defecto va a su inicio /{locale} con 307", () => {
		const r = competitionRootRedirect();
		expect(r.source).toBe("/:locale(es|en)/ar/liga-profesional");
		expect(r.destination).toBe("/:locale");
		expect(r.statusCode).toBe(307);
	});
	it("las demas competencias NO redirigen: su raiz es su inicio", () => {
		// Un solo redirect de raiz y solo para la LPF (la Libertadores tiene pagina propia).
		expect(competitionRootRedirect().source).not.toContain("libertadores");
		expect(competitionRootRedirect().source).not.toContain(":scope");
	});
});

describe("equipos por competencia", () => {
	it("cada competencia del catalogo habilita su seccion equipos", () => {
		for (const c of COMPETITIONS) {
			expect(routeCompetition(c.scope, c.slug, "equipos")).toBe(c);
		}
	});
	it("equipos no es una seccion migrada: /{locale}/equipos no redirige", () => {
		expect(COMPETITION_SECTIONS).not.toContain("equipos");
		expect(legacyRedirects().some((r) => r.source.includes("equipos"))).toBe(
			false,
		);
	});
	it("compHref arma /{scope}/{comp}/equipos", () => {
		expect(compHref("conmebol/libertadores", "equipos")).toBe(
			"/conmebol/libertadores/equipos",
		);
	});
});

describe("compHomeHref", () => {
	it("la LPF vive en / y las demas en /{scope}/{comp}", () => {
		expect(compHomeHref("ar/liga-profesional")).toBe("/");
		expect(compHomeHref("conmebol/libertadores")).toBe(
			"/conmebol/libertadores",
		);
	});
});
