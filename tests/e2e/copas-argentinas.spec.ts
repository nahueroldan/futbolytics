import { expect, type Locator, type Page, test } from "@playwright/test";
import { COPAS_AR, COPAS_AR_LIVE, rutaCopaAr } from "./datos";

/**
 * Copa Argentina, Supercopa y Trofeo de Campeones: copas de eliminacion directa SIN
 * grupos ni tablas (secciones fixture, llaves y equipos). Partidos sinteticos entre
 * equipos de la LPF (seed: `seedCopasArgentinas`). Con la competencia en `preview`
 * el sitio no la muestra (404 y fuera de Ajustes); en `live` se prueban inicio,
 * fixture, llaves, equipos, ajustes y sitemap. La LPF no cambia.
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

test.describe("Copas argentinas en preview: invisibles", () => {
	test.skip(COPAS_AR_LIVE, "las copas estan live");

	for (const copa of COPAS_AR) {
		test(`${copa.slug}: inicio y llaves responden 404`, async ({ page }) => {
			for (const parte of [[], ["llaves"]]) {
				const res = await page.goto(rutaCopaAr("es", copa.slug, ...parte));
				expect(res?.status()).toBe(404);
			}
		});
	}
});

test.describe("Copas argentinas live", () => {
	test.skip(!COPAS_AR_LIVE, "las copas estan en preview");

	for (const copa of COPAS_AR) {
		test(`${copa.slug}: la raiz es el inicio, sin grupos ni tablas`, async ({
			page,
			request,
		}) => {
			const res = await request.get(rutaCopaAr("es", copa.slug), {
				maxRedirects: 0,
			});
			expect(res.status()).toBe(200);
			await page.goto(rutaCopaAr("es", copa.slug));
			await expect(page.getByRole("heading", { level: 1 })).toHaveText(
				copa.nombre,
			);
			await expect(page.getByRole("heading", { name: /grupo/i })).toHaveCount(
				0,
			);
			// Sin tablas: la seccion no existe.
			const tablas = await page.goto(rutaCopaAr("es", copa.slug, "tablas"));
			expect(tablas?.status()).toBe(404);
			const promedios = await page.goto(
				rutaCopaAr("es", copa.slug, "promedios"),
			);
			expect(promedios?.status()).toBe(404);
		});

		for (const seccion of ["fixture", "llaves", "equipos"]) {
			test(`${copa.slug}: /${seccion} responde 200`, async ({ page }) => {
				const res = await page.goto(rutaCopaAr("es", copa.slug, seccion));
				expect(res?.status()).toBe(200);
			});
		}
	}

	test("Copa Argentina: el cuadro muestra de octavos a la final (sin 64avos ni 32avos)", async ({
		page,
	}) => {
		await page.goto(rutaCopaAr("es", "copa-argentina", "llaves"));
		await expect(
			page.getByRole("heading", { name: "Octavos", exact: true }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: /Dieciseisavos/ }),
		).toHaveCount(0);
		await expect(
			page.getByRole("heading", { name: "Cuartos", exact: true }),
		).toBeVisible();
	});

	test("Supercopa: el cuadro es solo la final, sin rondas vacias", async ({
		page,
	}) => {
		await page.goto(rutaCopaAr("es", "supercopa-argentina", "llaves"));
		await expect(
			page.getByRole("heading", { name: "Final", exact: true }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Octavos", exact: true }),
		).toHaveCount(0);
		await expect(
			page.getByRole("heading", { name: "Cuartos", exact: true }),
		).toHaveCount(0);
	});

	test("Ajustes: Argentina ofrece las 4 competencias y la navegacion no lleva a Tablas", async ({
		page,
	}) => {
		await page.goto(rutaCopaAr("es", "copa-argentina"));
		const dialogo = await abrirAjustes(page);
		for (const nombre of [
			"Liga Profesional",
			"Copa Argentina",
			"Supercopa Argentina",
			"Trofeo de Campeones",
		])
			await expect(
				dialogo.getByRole("radio", { name: nombre, exact: true }),
			).toHaveCount(1);
		await page.keyboard.press("Escape");
		await expect(page.getByRole("link", { name: "Tablas" })).toHaveCount(0);
	});

	test("el sitemap lista las secciones de las 3 copas y ninguna tabla", async ({
		request,
	}) => {
		const xml = await (await request.get("/sitemap.xml")).text();
		for (const copa of COPAS_AR) {
			expect(xml).toContain(`/es/ar/${copa.slug}/llaves`);
			expect(xml).toContain(`/es/ar/${copa.slug}/equipos`);
			expect(xml).not.toContain(`/es/ar/${copa.slug}/tablas`);
		}
	});
});
