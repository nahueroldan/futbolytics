import { expect, type Locator, type Page, test } from "@playwright/test";
import { getCompetitions } from "../../lib/competitions";
import { LIBERTADORES_LIVE } from "./datos";

async function hidratado(boton: Locator) {
	await expect
		.poll(() =>
			boton.evaluate((el) =>
				Object.keys(el).some((k) => k.startsWith("__reactProps")),
			),
		)
		.toBe(true);
}

/** Abre Ajustes: el FAB desde 1024px; en menos, "Mas" > "Ajustes". */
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

for (const ancho of [390, 1280] as const) {
	test.describe(`Ajustes: Pais y competencia primero (${ancho}px)`, () => {
		test.beforeEach(async ({ page }) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.setViewportSize({ width: ancho, height: 900 });
			await page.goto("/es");
		});

		test("lo primero que se ve y se enfoca es el bloque Pais y competencia", async ({
			page,
		}) => {
			const dialogo = await abrirAjustes(page);
			const titulos = await dialogo
				.getByRole("heading", { level: 3 })
				.allTextContents();
			expect(titulos[0]).toBe("País y competencia");
			const inicio = ancho >= 640 ? ["Inicio"] : [];
			expect(titulos.slice(1)).toEqual([...inicio, "Idioma", "Tema"]);

			// El bloque nunca se oculta: muestra pais y competencia elegidos (con una sola
			// opcion, como antes de la Libertadores, ademas la nota de "mas proximamente").
			const pais = dialogo.getByRole("radiogroup", { name: "Países" });
			const argentina = pais.getByRole("radio", { name: "Argentina" });
			await expect(argentina).toHaveAttribute("aria-checked", "true");
			await expect(
				dialogo.getByRole("radio", { name: "Liga Profesional" }),
			).toHaveAttribute("aria-checked", "true");
			await expect(
				dialogo.getByText("Más competencias próximamente"),
			).toHaveCount(LIBERTADORES_LIVE ? 0 : 1);
			await expect(pais.getByRole("radio")).toHaveCount(
				LIBERTADORES_LIVE ? 2 : 1,
			);

			// El primer foco cae en el bloque, que queda por encima del resto.
			await expect(argentina).toBeFocused();
			const yPais = (await pais.boundingBox())?.y ?? 0;
			const yTema =
				(await dialogo.getByRole("heading", { name: "Tema" }).boundingBox())
					?.y ?? 0;
			expect(yPais).toBeLessThan(yTema);
		});

		test("elegir competencia con teclado la deja seleccionada", async ({
			page,
		}) => {
			const dialogo = await abrirAjustes(page);
			// Roving tabindex: un solo tabstop por grupo, Tab pasa del pais a la competencia.
			await page.keyboard.press("Tab");
			const liga = dialogo.getByRole("radio", { name: "Liga Profesional" });
			await expect(liga).toBeFocused();
			await page.keyboard.press("Space");
			await expect(liga).toHaveAttribute("aria-checked", "true");
			await expect(liga).toBeFocused();
			// Objetivo de al menos 44px.
			expect((await liga.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(
				44,
			);
			await page.keyboard.press("Escape");
			await expect(dialogo).toBeHidden();
		});

		test("las competencias van agrupadas en Ligas y Copas con filas de 44px", async ({
			page,
		}) => {
			const dialogo = await abrirAjustes(page);
			const lista = dialogo.getByRole("radiogroup", { name: "Competencias" });
			const grupos = lista.getByRole("group");
			await expect(grupos).toHaveCount(2);
			await expect(grupos.nth(0)).toHaveAccessibleName("Ligas");
			await expect(grupos.nth(1)).toHaveAccessibleName("Copas");
			await expect(
				grupos.nth(0).getByRole("radio", { name: "Liga Profesional" }),
			).toBeVisible();
			await expect(
				grupos
					.nth(1)
					.getByRole("radio", { name: "Copa Argentina", exact: true }),
			).toBeVisible();
			const filas = lista.getByRole("radio");
			const n = await filas.count();
			expect(n).toBe(getCompetitions("AR").length);
			for (let i = 0; i < n; i++) {
				await filas.nth(i).scrollIntoViewIfNeeded();
				expect(
					(await filas.nth(i).boundingBox())?.height ?? 0,
				).toBeGreaterThanOrEqual(44);
			}
		});

		test("el chip del pais muestra el conteo y su nombre accesible es el pais", async ({
			page,
		}) => {
			const dialogo = await abrirAjustes(page);
			const argentina = dialogo
				.getByRole("radiogroup", { name: "Países" })
				.getByRole("radio", { name: "Argentina", exact: true });
			await expect(argentina).toContainText(
				`· ${getCompetitions("AR").length}`,
			);
			await expect(argentina).toHaveAccessibleDescription(/competencias/);
		});

		test("las flechas recorren las filas en orden visual (Ligas y despues Copas)", async ({
			page,
		}) => {
			const dialogo = await abrirAjustes(page);
			const lista = dialogo.getByRole("radiogroup", { name: "Competencias" });
			const filas = lista.getByRole("radio");
			const nombres = (await filas.allInnerTexts()).map((t) =>
				t.split("\n")[0].trim(),
			);
			expect(nombres.slice(0, 3)).toEqual([
				"Liga Profesional",
				"Primera Nacional",
				"Primera B",
			]);
			// End salta a la ultima fila visual, Home vuelve a la primera.
			await filas.first().focus();
			await page.keyboard.press("End");
			await expect(filas.last()).toBeFocused();
			await page.keyboard.press("Home");
			await expect(filas.first()).toBeFocused();
		});
	});
}
