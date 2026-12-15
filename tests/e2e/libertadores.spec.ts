import { expect, type Locator, type Page, test } from "@playwright/test";
import {
	EQUIPOS_LIBERTADORES,
	LIBERTADORES_LIVE,
	rutaComp,
	rutaLib,
} from "./datos";

/**
 * Copa Libertadores 2026 con las capturas reales de ESPN (seed: `seedLibertadores`).
 * Con la competencia en `preview` el sitio no la muestra (404, ni en Ajustes ni en
 * /equipos); en `live` se prueban tablas de grupos, fixture, llaves de ida y vuelta
 * con penales, ajustes, equipos y sitemap. La LPF no cambia (la cubren los otros specs).
 */

async function hidratado(el: Locator) {
	await expect
		.poll(() =>
			el.evaluate((n) =>
				Object.keys(n).some((k) => k.startsWith("__reactProps")),
			),
		)
		.toBe(true);
}

async function abrirAjustes(page: Page) {
	const ancho = page.viewportSize()?.width ?? 1280;
	if (ancho < 1024) {
		const mas = page.getByRole("button", { name: "Más", exact: true });
		await hidratado(mas);
		await mas.click();
		await page.getByRole("button", { name: "Ajustes", exact: true }).click();
	} else {
		const fab = page.getByRole("button", { name: "Abrir ajustes" });
		await hidratado(fab);
		await fab.click();
	}
	const dialogo = page.getByRole("dialog", { name: "Ajustes" });
	await expect(dialogo).toBeVisible();
	return dialogo;
}

test.describe("Libertadores en preview: invisible", () => {
	test.skip(LIBERTADORES_LIVE, "la competencia esta live");

	for (const seccion of ["tablas", "fixture", "llaves"]) {
		test(`/${seccion} responde 404`, async ({ page }) => {
			const res = await page.goto(rutaLib("es", seccion));
			expect(res?.status()).toBe(404);
		});
	}

	test("Ajustes no ofrece CONMEBOL y /equipos no lista clubes de la copa", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		await expect(page.getByText(EQUIPOS_LIBERTADORES[0].name)).toHaveCount(0);
		const dialogo = await abrirAjustes(page);
		await expect(dialogo.getByRole("radio", { name: "CONMEBOL" })).toHaveCount(
			0,
		);
		await expect(
			dialogo.getByRole("radio", { name: "Copa Libertadores" }),
		).toHaveCount(0);
	});
});

test.describe("Libertadores live", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");

	test("la raiz es el inicio de la copa (no redirige)", async ({ request }) => {
		const res = await request.get(rutaLib("es"), { maxRedirects: 0 });
		expect(res.status()).toBe(200);
	});

	test.describe("tablas: 8 grupos de 4", () => {
		test("el primer grupo trae 4 equipos y los 2 primeros clasifican", async ({
			page,
		}) => {
			const res = await page.goto(rutaLib("es", "tablas"));
			expect(res?.status()).toBe(200);
			await expect(
				page.getByRole("heading", { name: "Grupo A" }),
			).toBeVisible();
			const grupos = page.getByRole("navigation", { name: "Elegir grupo" });
			await expect(grupos.getByRole("link")).toHaveCount(8);
			// Sin Apertura/Clausura/Anual ni zonas: son de la liga.
			await expect(page.getByRole("link", { name: "Anual" })).toHaveCount(0);
			await expect(page.getByRole("link", { name: "Apertura" })).toHaveCount(0);
			const tabla = page.getByRole("table", { name: /Grupo A/ });
			const filas = tabla.locator("tbody tr:has(a)");
			await expect(filas).toHaveCount(4);
			await expect(filas.first()).toContainText("Flamengo");
			// Los 2 primeros clasifican a octavos (no "a playoffs": son de la liga).
			await expect(
				page.getByText("(clasifica a octavos de final)"),
			).toHaveCount(2);
			await expect(
				page.getByText("Clasifican a octavos de final: primeros 2"),
			).toBeVisible();
			await expect(page.getByText(/playoffs/)).toHaveCount(0);
		});

		test("cada grupo existe y las vistas de la liga dan 404", async ({
			page,
		}) => {
			for (const g of "abcdefgh") {
				const res = await page.goto(rutaLib("es", "tablas", `grupo-${g}`));
				expect(res?.status(), `grupo-${g}`).toBe(200);
			}
			for (const vista of [
				"zona-a",
				"anual",
				"apertura",
				"clausura",
				"grupo-z",
			]) {
				const res = await page.goto(rutaLib("es", "tablas", vista));
				expect(res?.status(), vista).toBe(404);
			}
		});

		test("ingles: etiquetas y metadata de la copa", async ({ page }) => {
			await page.goto(rutaLib("en", "tablas", "grupo-b"));
			await expect(
				page.getByRole("heading", { name: "Group B" }),
			).toBeVisible();
			await expect(page).toHaveTitle(/Copa Libertadores standings/);
		});
	});

	test.describe("fixture: previas, grupos, ida y vuelta y final", () => {
		test("fases de la copa con nombres traducidos", async ({ page }) => {
			const res = await page.goto(rutaLib("es", "fixture"));
			expect(res?.status()).toBe(200);
			const fases = page.getByRole("navigation", { name: "Elegir fase" });
			for (const nombre of [
				"Fases previas",
				"Fase de grupos",
				"Fase final",
				"Final",
			])
				await expect(
					fases.getByRole("link", { name: nombre, exact: true }),
				).toBeVisible();
		});

		test("las rondas previas se llaman Fase previa N y marcan ida y vuelta", async ({
			page,
		}) => {
			await page.goto(rutaLib("es", "fixture", "previa", 1));
			await expect(page.getByText("Fase previa 1").first()).toBeVisible();
			await expect(page.getByText(/Ida/).first()).toBeVisible();
			await expect(page.getByText(/Vuelta/).first()).toBeVisible();
		});

		test("octavos (ida y vuelta con penales) y la final unica", async ({
			page,
		}) => {
			await page.goto(rutaLib("es", "fixture", "eliminatorias", 1));
			await expect(
				page.getByRole("heading", { name: /Fase final/ }),
			).toContainText("Octavos");
			await expect(page.getByText(/Octavos · Ida/).first()).toBeVisible();
			await expect(page.getByText(/Octavos · Vuelta/).first()).toBeVisible();
			const res = await page.goto(rutaLib("es", "fixture", "final", 1));
			expect(res?.status()).toBe(200);
			await expect(page.getByRole("heading", { name: /Final/ })).toContainText(
				"Final",
			);
			await expect(page.getByText("Palmeiras").first()).toBeVisible();
			await expect(page.getByText(/Ida|Vuelta/)).toHaveCount(0);
		});

		test("por dia: usa la zona horaria de Argentina", async ({ page }) => {
			const res = await page.goto(
				rutaLib("es", "fixture", "dia", "2026-11-28"),
			);
			expect(res?.status()).toBe(200);
			await expect(page.getByText("Palmeiras").first()).toBeVisible();
		});
	});

	test.describe("llaves: octavos a final con ida y vuelta", () => {
		test("4 rondas, global, penales y campeon", async ({ page }) => {
			const res = await page.goto(rutaLib("es", "llaves"));
			expect(res?.status()).toBe(200);
			for (const ronda of ["Octavos", "Cuartos", "Semifinal", "Final"])
				await expect(
					page.getByRole("heading", { name: ronda, exact: true }),
				).toBeVisible();
			await expect(page.getByText(/Global \d+-\d+/).first()).toBeVisible();
			await expect(page.getByText(/pen\. \d+-\d+/).first()).toBeVisible();
			await expect(page.getByText("Campeón").first()).toBeVisible();
			// Sin selector de torneo (Apertura/Clausura): una copa tiene un solo cuadro.
			await expect(page.getByRole("link", { name: "Clausura" })).toHaveCount(0);
			const noExiste = await page.goto(rutaLib("es", "llaves", "clausura"));
			expect(noExiste?.status()).toBe(404);
		});
	});

	test.describe("sin promedios", () => {
		test("/promedios no existe para la copa", async ({ page }) => {
			const res = await page.goto(rutaLib("es", "promedios"));
			expect(res?.status()).toBe(404);
		});
	});

	test.describe("ajustes: pais/ambito CONMEBOL", () => {
		test("el selector ofrece CONMEBOL y su competencia; la nota de 'proximamente' ya no va", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es");
			const dialogo = await abrirAjustes(page);
			const pais = dialogo.getByRole("radiogroup", { name: "Países" });
			await expect(pais.getByRole("radio")).toHaveCount(2);
			await expect(
				dialogo.getByText("Más competencias próximamente"),
			).toHaveCount(0);
			await pais.getByRole("radio", { name: "CONMEBOL" }).click();
			// Desde el inicio, elegir otra competencia lleva a SU inicio.
			await page.waitForURL(`**${rutaLib("es")}`);
			await expect(
				dialogo.getByRole("radio", { name: "Copa Libertadores" }),
			).toHaveAttribute("aria-checked", "true");
		});

		test("dentro de la copa, cambiar a Argentina lleva a la misma seccion de la LPF", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto(rutaLib("es", "fixture"));
			const dialogo = await abrirAjustes(page);
			const pais = dialogo.getByRole("radiogroup", { name: "Países" });
			await expect(
				pais.getByRole("radio", { name: "CONMEBOL" }),
			).toHaveAttribute("aria-checked", "true");
			await pais.getByRole("radio", { name: "Argentina" }).click();
			await page.waitForURL(`**${rutaComp("es", "fixture")}`);
		});
	});

	test.describe("equipos: 70 clubes en el carrusel", () => {
		test("lista los clubes de la copa y la ficha de uno extranjero abre", async ({
			page,
		}) => {
			await page.goto("/es/equipos");
			await expect(page.locator(".tcar > li")).toHaveCount(70);
			const club = EQUIPOS_LIBERTADORES.find((t) => t.slug === "flamengo");
			expect(club).toBeTruthy();
			const res = await page.goto("/es/equipos/flamengo");
			expect(res?.status()).toBe(200);
			await expect(
				page.getByRole("heading", { name: "Flamengo" }),
			).toBeVisible();
			// Su unica competencia es la copa: partidos de grupos contra Estudiantes.
			await expect(
				page.getByText("Estudiantes de La Plata").first(),
			).toBeVisible();
		});
	});

	test("sitemap: incluye las secciones de la copa y no sus promedios", async ({
		request,
	}) => {
		const res = await request.get("/sitemap.xml");
		const xml = await res.text();
		for (const seccion of ["tablas", "fixture", "llaves"])
			expect(xml).toContain(`/es/conmebol/libertadores/${seccion}<`);
		expect(xml).not.toContain("/conmebol/libertadores/promedios");
		expect(xml).toContain("/es/equipos/flamengo<");
	});

	test("la LPF sigue siendo la competencia del inicio", async ({ page }) => {
		await page.goto("/es");
		await expect(
			page.getByRole("heading", { level: 1, name: "Liga Profesional" }),
		).toBeVisible();
	});
});
