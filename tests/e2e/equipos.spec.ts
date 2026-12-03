import { expect, test } from "@playwright/test";
import { EQUIPOS } from "./datos";

test.describe("equipos: cartas con carrusel", () => {
	test("la carta se da vuelta con el boton, con Enter y vuelve al frente", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es/equipos");
		const carta = page.locator(".tc").first();
		await expect(carta).toHaveAttribute("data-flipped", "false");

		const frente = carta.getByRole("button", {
			name: /^Dar vuelta la carta de /,
		});
		await expect(frente).toHaveAttribute("aria-pressed", "false");
		await frente.click();
		await expect(carta).toHaveAttribute("data-flipped", "true");
		// El frente deja de estar disponible (aria-hidden + inert); el dorso lo reemplaza.
		await expect(carta.locator(".tc-front")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
		await expect(carta.locator(".tc-back")).toHaveAttribute(
			"aria-hidden",
			"false",
		);

		const dorso = carta.getByRole("button", {
			name: /^Dar vuelta la carta de /,
		});
		await expect(dorso).toHaveAttribute("aria-pressed", "true");
		await dorso.focus();
		await page.keyboard.press("Enter");
		await expect(carta).toHaveAttribute("data-flipped", "false");
	});

	test("Ver ficha lleva a la ficha del equipo (la carta no es un enlace)", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		const carta = page.locator(".tc").first();
		await expect(carta.locator("a:has(.tc-art)")).toHaveCount(0);
		await carta.getByRole("link", { name: /^Ver ficha de / }).click();
		await expect(page).toHaveURL(/\/es\/equipos\/[a-z0-9-]+$/);
	});

	test("las flechas del teclado y los botones mueven el carrusel", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		const anterior = page.getByRole("button", { name: "Carta anterior" });
		const siguiente = page.getByRole("button", { name: "Carta siguiente" });
		await expect(anterior).toHaveAttribute("aria-disabled", "true");

		await page.locator(".tc-flip").first().focus();
		await page.keyboard.press("ArrowRight");
		await page.keyboard.press("ArrowRight");
		await expect(anterior).not.toHaveAttribute("aria-disabled", "true");
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await expect(anterior).toHaveAttribute("aria-disabled", "true");
		// Los botones de flecha tambien avanzan.
		await siguiente.click();
		await expect(anterior).not.toHaveAttribute("aria-disabled", "true");
	});

	test("hay una carta por equipo con sus estadisticas y el orden alfabetico", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		await expect(page.locator(".tcar > li")).toHaveCount(EQUIPOS.length);
		const nombres = await page.locator(".tc-front .tc-name").allTextContents();
		expect(nombres).toEqual(
			[...nombres].sort((a, b) => a.localeCompare(b, "es")),
		);
		await expect(
			page.locator(".tc-front .tc-stats").first().locator("dt"),
		).toHaveText(["PJ", "G", "E", "P", "GF", "GC"]);
	});
});
