import { expect, test } from "@playwright/test";
import { RUTAS } from "./datos";

// Cada ruta responde con el status esperado y tiene un h1 (el 404 tambien).
for (const { nombre, ruta, status } of RUTAS) {
	test(`smoke: ${nombre} (${ruta}) responde ${status} y tiene h1`, async ({
		page,
	}) => {
		const res = await page.goto(ruta);
		expect(res?.status()).toBe(status);
		await expect(page.locator("h1").first()).toBeAttached();
	});
}
