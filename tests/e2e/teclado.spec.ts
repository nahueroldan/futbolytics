import { expect, test } from "@playwright/test";
import { DIA_SIGUIENTE, DIA_TERMINADO, rutaComp } from "./datos";

test.describe("teclado", () => {
	test("el selector de dia no navega al cambiar y si al apretar Ir", async ({
		page,
	}) => {
		const inicio = rutaComp("es", "fixture", "dia", DIA_TERMINADO);
		await page.goto(inicio);
		const selector = page.getByLabel("Elegir un día con partidos");
		await expect(selector).toBeVisible();

		// Cambiar la opcion (como con las flechas) no navega.
		await selector.selectOption(DIA_SIGUIENTE);
		await page.waitForTimeout(500);
		expect(new URL(page.url()).pathname).toBe(inicio);

		// "Ir" confirma y navega.
		await page.getByRole("button", { name: "Ir", exact: true }).click();
		await expect(page).toHaveURL(
			new RegExp(`/es/ar/liga-profesional/fixture/dia/${DIA_SIGUIENTE}$`),
		);
	});

	test("el boton de Ajustes se alcanza con menos de 15 Tab y el dialogo cierra con Escape", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		const fab = page.getByRole("button", { name: "Abrir ajustes" });
		await expect(fab).toBeVisible();

		let tabs = 0;
		while (tabs < 15) {
			await page.keyboard.press("Tab");
			tabs++;
			if (await fab.evaluate((el) => el === document.activeElement)) break;
		}
		expect(tabs).toBeLessThan(15);
		await expect(fab).toBeFocused();

		await page.keyboard.press("Enter");
		const dialogo = page.getByRole("dialog");
		await expect(dialogo).toBeVisible();

		await page.keyboard.press("Escape");
		await expect(dialogo).toBeHidden();
		await expect(fab).toBeFocused();
	});
});
