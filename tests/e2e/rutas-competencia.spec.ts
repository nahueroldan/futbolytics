import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
	COMP_SCOPE,
	COMP_SLUG,
	DIA_TERMINADO,
	EQUIPOS,
	rutaComp,
} from "./datos";

const LOCALES = ["es", "en"] as const;
const SECCIONES = ["tablas", "fixture", "llaves", "promedios"] as const;
const BASE = `/${COMP_SCOPE}/${COMP_SLUG}`;

/** Ruta + query de la cabecera `Location` (puede venir absoluta). */
function destino(location: string | undefined): string {
	const u = new URL(location ?? "", "http://x");
	return `${u.pathname}${u.search}`;
}

async function hidratado(el: Locator) {
	await expect
		.poll(() =>
			el.evaluate((n) =>
				Object.keys(n).some((k) => k.startsWith("__reactProps")),
			),
		)
		.toBe(true);
}

test.describe("URLs viejas: redirigen a la LPF con 301", () => {
	for (const locale of LOCALES) {
		const casos: [string, string][] = [
			...SECCIONES.map((s): [string, string] => [`/${s}`, `/${s}`]),
			["/tablas/anual", "/tablas/anual"],
			["/tablas/apertura/zona-a", "/tablas/apertura/zona-a"],
			["/fixture/apertura/3", "/fixture/apertura/3"],
			["/fixture/dia", "/fixture/dia"],
			[`/fixture/dia/${DIA_TERMINADO}`, `/fixture/dia/${DIA_TERMINADO}`],
			["/llaves/clausura", "/llaves/clausura"],
		];
		for (const [vieja, nueva] of casos) {
			test(`/${locale}${vieja} -> 301 /${locale}${BASE}${nueva}`, async ({
				request,
			}) => {
				const res = await request.get(`/${locale}${vieja}`, {
					maxRedirects: 0,
				});
				expect(res.status()).toBe(301);
				expect(destino(res.headers().location)).toBe(
					`/${locale}${BASE}${nueva}`,
				);
			});
		}
	}

	test("conserva la query", async ({ request }) => {
		const res = await request.get("/es/tablas?x=1", { maxRedirects: 0 });
		expect(res.status()).toBe(301);
		expect(destino(res.headers().location)).toBe(`/es${BASE}/tablas?x=1`);
	});

	test("seguir la redireccion termina en una pagina 200", async ({ page }) => {
		const res = await page.goto("/es/fixture/apertura/1");
		expect(res?.status()).toBe(200);
		expect(new URL(page.url()).pathname).toBe(`/es${BASE}/fixture/apertura/1`);
	});
});

test.describe("raiz de competencia, 404 y rutas globales", () => {
	for (const locale of LOCALES) {
		test(`/${locale}${BASE} -> 307 al inicio /${locale} (una sola URL por inicio)`, async ({
			request,
		}) => {
			const res = await request.get(`/${locale}${BASE}`, { maxRedirects: 0 });
			expect(res.status()).toBe(307);
			expect(destino(res.headers().location)).toBe(`/${locale}`);
		});
	}

	for (const ruta of [
		"/es/xx/nada/tablas",
		"/es/ar/nada/tablas",
		"/en/ar/nada/fixture/dia/2026-01-20",
		"/es/ar/liga-profesional/inexistente",
		"/es/xx/nada",
	]) {
		test(`404 real en ${ruta}`, async ({ request }) => {
			const res = await request.get(ruta);
			expect(res.status()).toBe(404);
		});
	}

	test("vistas inexistentes de una competencia valida siguen dando 404", async ({
		request,
	}) => {
		for (const sufijo of [
			"/tablas/zona-z",
			"/tablas/anual/mas",
			"/fixture/inexistente",
			"/fixture/apertura/999",
			"/fixture/dia/2020-01-01",
			"/llaves/invierno",
		]) {
			const res = await request.get(`/es${BASE}${sufijo}`);
			expect(res.status(), sufijo).toBe(404);
		}
	});

	test("inicio, equipos y fichas siguen globales (sin redireccion)", async ({
		request,
	}) => {
		for (const ruta of [
			"/es",
			"/en/equipos",
			`/es/equipos/${EQUIPOS[0].slug}`,
			`/es/equipos/${EQUIPOS[0].slug}/vs/${EQUIPOS[3].slug}`,
		]) {
			const res = await request.get(ruta, { maxRedirects: 0 });
			expect(res.status(), ruta).toBe(200);
		}
	});

	test("estadisticas sigue con su 301 a equipos", async ({ request }) => {
		const res = await request.get("/es/estadisticas", { maxRedirects: 0 });
		expect(res.status()).toBe(301);
		expect(destino(res.headers().location)).toBe("/es/equipos");
	});
});

test.describe("SEO: canonical y hreflang a las rutas nuevas", () => {
	const paginas: [string, string][] = [
		["tablas", "tablas"],
		["tablas anual", "tablas/anual"],
		["fixture", "fixture"],
		["fixture fecha", "fixture/apertura/2"],
		["fixture dia", `fixture/dia/${DIA_TERMINADO}`],
		["llaves", "llaves"],
		["llaves torneo", "llaves/apertura"],
		["promedios", "promedios"],
	];
	for (const [nombre, sufijo] of paginas) {
		test(`${nombre}: canonical y alternates`, async ({ page }) => {
			await page.goto(`/es${BASE}/${sufijo}`);
			const canonical = await page
				.locator('link[rel="canonical"]')
				.getAttribute("href");
			expect(new URL(canonical ?? "").pathname).toBe(`/es${BASE}/${sufijo}`);
			const alternates = await page
				.locator('link[rel="alternate"][hreflang]')
				.evaluateAll((els) =>
					Object.fromEntries(
						els.map((e) => [
							e.getAttribute("hreflang"),
							new URL(e.getAttribute("href") ?? "").pathname,
						]),
					),
				);
			expect(alternates).toEqual({
				es: `/es${BASE}/${sufijo}`,
				en: `/en${BASE}/${sufijo}`,
				"x-default": `/es${BASE}/${sufijo}`,
			});
		});
	}

	test("en ingles el canonical es el ingles", async ({ page }) => {
		await page.goto(rutaComp("en", "tablas"));
		const canonical = await page
			.locator('link[rel="canonical"]')
			.getAttribute("href");
		expect(new URL(canonical ?? "").pathname).toBe(`/en${BASE}/tablas`);
	});

	test("sitemap.xml: todas las secciones por idioma y ninguna URL vieja", async ({
		request,
	}) => {
		const res = await request.get("/sitemap.xml");
		expect(res.status()).toBe(200);
		const xml = await res.text();
		const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
			(m) => new URL(m[1]).pathname,
		);
		for (const locale of LOCALES) {
			for (const s of SECCIONES) {
				expect(locs, `${locale}/${s}`).toContain(`/${locale}${BASE}/${s}`);
			}
			expect(locs).toContain(`/${locale}/equipos`);
			expect(locs).toContain(`/${locale}`);
		}
		const viejas = locs.filter((p) =>
			/^\/(es|en)\/(tablas|fixture|llaves|promedios)(\/|$)/.test(p),
		);
		expect(viejas).toEqual([]);
		// Alternates por idioma en cada seccion de competencia.
		for (const s of SECCIONES) {
			for (const l of [...LOCALES, "x-default"]) {
				const destino = l === "x-default" ? "es" : l;
				expect(xml).toMatch(
					new RegExp(`hreflang="${l}" href="[^"]*/${destino}${BASE}/${s}"`),
				);
			}
		}
	});
});

test.describe("generacion estatica", () => {
	test("el prerender-manifest incluye cada seccion x idioma x competencia", () => {
		const archivo = path.join(
			process.cwd(),
			".next",
			"prerender-manifest.json",
		);
		test.skip(!existsSync(archivo), "sin build local (.next)");
		const manifest = JSON.parse(readFileSync(archivo, "utf8")) as {
			routes: Record<string, unknown>;
		};
		const rutas = Object.keys(manifest.routes);
		for (const locale of LOCALES) {
			for (const s of SECCIONES) {
				expect(rutas, `${locale}/${s}`).toContain(`/${locale}${BASE}/${s}`);
			}
			expect(rutas).toContain(`/${locale}${BASE}/tablas/anual`);
			expect(rutas).toContain(`/${locale}${BASE}/fixture/dia`);
			expect(rutas).toContain(`/${locale}${BASE}/fixture/dia/${DIA_TERMINADO}`);
		}
		// Ninguna ruta vieja se prerenderiza.
		expect(
			rutas.filter((r) =>
				/^\/(es|en)\/(tablas|fixture|llaves|promedios)/.test(r),
			),
		).toEqual([]);
	});
});

test.describe("navegacion de escritorio (1280px)", () => {
	test.use({ viewport: { width: 1280, height: 900 } });

	for (const [nombre, ruta] of [
		["inicio", "/es"],
		["equipos", "/es/equipos"],
		["competencia", rutaComp("es", "fixture", "dia", DIA_TERMINADO)],
	] as const) {
		test(`el menu superior enlaza a la competencia (${nombre})`, async ({
			page,
		}) => {
			await page.goto(ruta);
			const nav = page.getByRole("navigation", { name: "Principal" });
			const href = (n: string) =>
				nav.getByRole("link", { name: n, exact: true }).getAttribute("href");
			expect(await href("Tablas")).toBe(`/es${BASE}/tablas`);
			expect(await href("Fixture")).toBe(`/es${BASE}/fixture`);
			expect(await href("Llaves")).toBe(`/es${BASE}/llaves`);
			expect(await href("Promedios")).toBe(`/es${BASE}/promedios`);
			expect(await href("Equipos")).toBe(`/es${BASE}/equipos`);
		});
	}

	test("el activo es el mismo con el prefijo de competencia", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "tablas", "anual"));
		const nav = page.getByRole("navigation", { name: "Principal" });
		await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
		await expect(
			nav.getByRole("link", { name: "Tablas", exact: true }),
		).toHaveAttribute("aria-current", "page");
		await page.goto(rutaComp("es", "fixture", "dia", DIA_TERMINADO));
		await expect(
			nav.getByRole("link", { name: "Fixture", exact: true }),
		).toHaveAttribute("aria-current", "page");
	});

	test("los enlaces internos de las paginas usan la competencia", async ({
		page,
	}) => {
		await page.goto("/es");
		const hrefs = await page
			.locator("main a[href]")
			.evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
		expect(hrefs.length).toBeGreaterThan(0);
		expect(
			hrefs.filter((h) =>
				/^\/(es|en)\/(tablas|fixture|llaves|promedios)(\/|$)/.test(h),
			),
		).toEqual([]);
		expect(hrefs.some((h) => h === `/es${BASE}/tablas`)).toBe(true);

		await page.goto(rutaComp("es", "fixture"));
		const pills = await page
			.locator("main a[href]")
			.evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
		expect(
			pills.filter((h) =>
				/^\/(es|en)\/(tablas|fixture|llaves|promedios)(\/|$)/.test(h),
			),
		).toEqual([]);
		expect(pills).toContain(`/es${BASE}/fixture/dia`);
	});
});

test.describe("seleccion de competencia", () => {
	test.use({ viewport: { width: 1280, height: 900 } });

	async function abrirAjustes(page: Page) {
		const fab = page.getByRole("button", { name: "Abrir ajustes" });
		await hidratado(fab);
		await fab.click();
		const dialogo = page.getByRole("dialog", { name: "Ajustes" });
		await expect(dialogo).toBeVisible();
		return dialogo;
	}

	test("la ultima visitada queda en cookie y localStorage, y el inicio la muestra", async ({
		page,
		context,
	}) => {
		await page.goto(rutaComp("es", "tablas"));
		await expect
			.poll(() =>
				page.evaluate(() => localStorage.getItem("futbolytics:competition")),
			)
			.toBe("AR.liga-profesional");
		const cookies = await context.cookies();
		expect(cookies.find((c) => c.name === "fb_comp")?.value).toBe(
			"AR.liga-profesional",
		);
		// En el inicio el encabezado sigue mostrando la competencia guardada.
		await page.goto("/es/equipos");
		await expect(page.locator("header.brand-bar")).toContainText(
			"Liga Profesional",
		);
	});

	test("en una ruta de competencia el selector marca la de la URL y elegirla no cambia de pagina", async ({
		page,
	}) => {
		const ruta = rutaComp("es", "fixture", "apertura", 2);
		await page.goto(ruta);
		const dialogo = await abrirAjustes(page);
		const liga = dialogo.getByRole("radio", { name: "Liga Profesional" });
		await expect(liga).toHaveAttribute("aria-checked", "true");
		await liga.click();
		await page.waitForTimeout(400);
		expect(new URL(page.url()).pathname).toBe(ruta);
		// Elegir el pais ya elegido es un no-op visible (exact: las copas argentinas
		// tambien llevan "Argentina" en su nombre).
		await dialogo
			.getByRole("radio", { name: "Argentina", exact: true })
			.click();
		await page.waitForTimeout(400);
		expect(new URL(page.url()).pathname).toBe(ruta);
		await expect(liga).toHaveAttribute("aria-checked", "true");
	});
});
