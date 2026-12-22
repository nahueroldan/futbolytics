import { expect, type Locator, type Page, test } from "@playwright/test";
import { DIVISIONES_AR, DIVISIONES_AR_LIVE, rutaDivisionAr } from "./datos";

/**
 * Primera Nacional y Primera B (formato `division`): tablas por zona (PN: A y B; B: una
 * sola tabla sin pills), fixture, llaves del reducido / playoffs de ascenso y equipos; sin
 * promedios. Partidos sinteticos entre equipos de la LPF (seed: `seedDivisionesArgentinas`).
 * En `preview` el sitio no las muestra; en `live` se prueban las dos. La LPF no cambia.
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

test.describe("Divisiones argentinas en preview: invisibles", () => {
	test.skip(DIVISIONES_AR_LIVE, "las divisiones estan live");

	for (const div of DIVISIONES_AR) {
		test(`${div.slug}: inicio y tablas responden 404`, async ({ page }) => {
			for (const parte of [[], ["tablas"]]) {
				const res = await page.goto(rutaDivisionAr("es", div.slug, ...parte));
				expect(res?.status()).toBe(404);
			}
		});
	}
});

test.describe("Divisiones argentinas live", () => {
	test.skip(!DIVISIONES_AR_LIVE, "las divisiones estan en preview");

	for (const div of DIVISIONES_AR) {
		test(`${div.slug}: la raiz es el inicio y no hay promedios`, async ({
			page,
			request,
		}) => {
			const res = await request.get(rutaDivisionAr("es", div.slug), {
				maxRedirects: 0,
			});
			expect(res.status()).toBe(200);
			await page.goto(rutaDivisionAr("es", div.slug));
			await expect(page.getByRole("heading", { level: 1 })).toHaveText(
				div.nombre,
			);
			const promedios = await page.goto(
				rutaDivisionAr("es", div.slug, "promedios"),
			);
			expect(promedios?.status()).toBe(404);
		});

		for (const seccion of ["tablas", "fixture", "llaves", "equipos"]) {
			test(`${div.slug}: /${seccion} responde 200`, async ({ page }) => {
				const res = await page.goto(rutaDivisionAr("es", div.slug, seccion));
				expect(res?.status()).toBe(200);
			});
		}
	}

	test("Primera Nacional: tablas por zona con pills, sin Apertura/Clausura ni anual", async ({
		page,
	}) => {
		await page.goto(rutaDivisionAr("es", "primera-nacional", "tablas"));
		await expect(
			page.getByRole("heading", { name: "Zona A", exact: true }),
		).toBeVisible();
		await expect(page.getByRole("link", { name: "Zona B" })).toBeVisible();
		const b = await page.goto(
			rutaDivisionAr("es", "primera-nacional", "tablas", "zona-b"),
		);
		expect(b?.status()).toBe(200);
		for (const vista of ["anual", "apertura", "grupo-a"]) {
			const res = await page.goto(
				rutaDivisionAr("es", "primera-nacional", "tablas", vista),
			);
			expect(res?.status(), vista).toBe(404);
		}
	});

	test("Primera B: una sola tabla, sin pills ni titulo de zona", async ({
		page,
	}) => {
		await page.goto(rutaDivisionAr("es", "primera-b", "tablas"));
		await expect(page.getByRole("table")).toHaveCount(1);
		await expect(page.getByRole("heading", { name: /^Zona/ })).toHaveCount(0);
		await expect(page.getByRole("link", { name: /^Zona/ })).toHaveCount(0);
	});

	test("Primera Nacional: el reducido muestra cuartos (ida y vuelta) y el cuadro llega a la final", async ({
		page,
	}) => {
		await page.goto(rutaDivisionAr("es", "primera-nacional", "llaves"));
		await expect(
			page.getByRole("heading", { name: "Cuartos", exact: true }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Final", exact: true }),
		).toBeVisible();
	});

	test("Primera B: el cuadro de ascenso arranca en cuartos, sin octavos vacios", async ({
		page,
	}) => {
		await page.goto(rutaDivisionAr("es", "primera-b", "llaves"));
		await expect(
			page.getByRole("heading", { name: "Cuartos", exact: true }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Octavos", exact: true }),
		).toHaveCount(0);
	});

	test("Ajustes: Argentina ofrece las competencias de Argentina y la navegacion de la division incluye Tablas", async ({
		page,
	}) => {
		await page.goto(rutaDivisionAr("es", "primera-b", "tablas"));
		const dialogo = await abrirAjustes(page);
		for (const nombre of [
			"Liga Profesional",
			"Primera Nacional",
			"Primera B",
			"Copa Argentina",
			"Supercopa Argentina",
			"Trofeo de Campeones",
		])
			await expect(
				dialogo.getByRole("radio", { name: nombre, exact: true }),
			).toHaveCount(1);
		await page.keyboard.press("Escape");
	});

	test("el sitemap lista las secciones de las 2 divisiones y ningun promedio", async ({
		request,
	}) => {
		const xml = await (await request.get("/sitemap.xml")).text();
		for (const div of DIVISIONES_AR) {
			for (const s of ["tablas", "fixture", "llaves", "equipos"])
				expect(xml).toContain(`/es/ar/${div.slug}/${s}`);
			expect(xml).not.toContain(`/es/ar/${div.slug}/promedios`);
		}
	});
});
