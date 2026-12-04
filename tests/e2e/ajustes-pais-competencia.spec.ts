import { expect, type Locator, type Page, test } from "@playwright/test";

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

			// Con una sola opcion el bloque no se oculta: muestra pais y competencia elegidos.
			const pais = dialogo.getByRole("radiogroup", { name: "Países" });
			const argentina = pais.getByRole("radio", { name: "Argentina" });
			await expect(argentina).toHaveAttribute("aria-checked", "true");
			await expect(
				dialogo.getByRole("radio", { name: "Liga Profesional" }),
			).toHaveAttribute("aria-checked", "true");
			await expect(
				dialogo.getByText("Más competencias próximamente"),
			).toBeVisible();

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
			// Con una sola opcion las flechas no quitan la seleccion.
			await page.keyboard.press("ArrowDown");
			await expect(liga).toHaveAttribute("aria-checked", "true");
			// Objetivo de al menos 44px.
			expect((await liga.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(
				44,
			);
			await page.keyboard.press("Escape");
			await expect(dialogo).toBeHidden();
		});
	});
}
