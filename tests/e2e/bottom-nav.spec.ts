import { expect, type Locator, test } from "@playwright/test";
import { rutaComp } from "./datos";

/** Espera la hidratacion de React: antes de ella el boton no responde. */
async function hidratado(el: Locator) {
	await expect
		.poll(() =>
			el.evaluate((n) =>
				Object.keys(n).some((k) => k.startsWith("__reactProps")),
			),
		)
		.toBe(true);
}

const barra = (page: import("@playwright/test").Page) =>
	page.getByRole("navigation", { name: "Principal" });

test.describe("barra inferior movil (390px)", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

	test("existe, con 5 destinos y Mas; el activo lleva aria-current", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "tablas"));
		const nav = barra(page);
		await expect(nav).toBeVisible();
		await expect(nav.getByRole("link")).toHaveCount(5);
		await expect(
			nav.getByRole("link", { name: "Tablas", exact: true }),
		).toHaveAttribute("aria-current", "page");
		await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
		await expect(
			nav.getByRole("button", { name: "Más", exact: true }),
		).toBeVisible();

		// Flotante, centrada, con margen lateral y objetivos de al menos 44px.
		const caja = await nav.boundingBox();
		expect(caja?.x).toBeGreaterThanOrEqual(8);
		expect((caja?.x ?? 0) + (caja?.width ?? 0)).toBeLessThanOrEqual(390 - 8);
		for (const el of await nav.locator("a, button").all()) {
			const c = await el.boundingBox();
			expect(c?.width).toBeGreaterThanOrEqual(44);
			expect(c?.height).toBeGreaterThanOrEqual(44);
		}
		// Etiquetas visibles (no solo iconos).
		await expect(nav.getByText("Fixture", { exact: true })).toBeVisible();
	});

	// Los destinos de competencia llevan /ar/liga-profesional tambien desde las
	// rutas globales (inicio, equipos) y el activo se ve igual con el prefijo.
	for (const [nombre, ruta] of [
		["inicio", "/es"],
		["equipos", "/es/equipos"],
		["una ruta de competencia", rutaComp("es", "tablas", "anual")],
	] as const) {
		test(`los enlaces de la barra apuntan a la competencia (${nombre})`, async ({
			page,
		}) => {
			await page.goto(ruta);
			const nav = barra(page);
			const href = (n: string) =>
				nav.getByRole("link", { name: n, exact: true }).getAttribute("href");
			expect(await href("Tablas")).toBe("/es/ar/liga-profesional/tablas");
			expect(await href("Fixture")).toBe("/es/ar/liga-profesional/fixture");
			expect(await href("Llaves")).toBe("/es/ar/liga-profesional/llaves");
			expect(await href("Equipos")).toBe("/es/ar/liga-profesional/equipos");
			expect(await href("Inicio")).toBe("/es");
		});
	}

	test("no hay hamburguesa ni menu superior, y no hay enlaces duplicados en el arbol", async ({
		page,
	}) => {
		await page.goto("/es");
		await expect(page.getByRole("button", { name: /menú/i })).toHaveCount(0);
		// Solo una navegacion principal expuesta (la del escritorio es display:none).
		await expect(barra(page)).toHaveCount(1);
		await expect(
			page.getByRole("link", { name: "Tablas", exact: true }),
		).toHaveCount(1);
		// La competencia sigue en el encabezado.
		await expect(page.locator("header.brand-bar")).toBeVisible();
	});

	test("navega entre secciones y el activo cambia", async ({ page }) => {
		await page.goto("/es");
		const nav = barra(page);
		await expect(
			nav.getByRole("link", { name: "Inicio", exact: true }),
		).toHaveAttribute("aria-current", "page");
		await hidratado(nav.getByRole("link", { name: "Fixture", exact: true }));
		await nav.getByRole("link", { name: "Fixture", exact: true }).click();
		await expect(page).toHaveURL(/\/es\/ar\/liga-profesional\/fixture/);
		await expect(
			nav.getByRole("link", { name: "Fixture", exact: true }),
		).toHaveAttribute("aria-current", "page");
		await nav.getByRole("link", { name: "Equipos", exact: true }).click();
		await expect(page).toHaveURL(/\/es\/ar\/liga-profesional\/equipos$/);
		await expect(
			nav.getByRole("link", { name: "Equipos", exact: true }),
		).toHaveAttribute("aria-current", "page");
	});

	test("Mas abre con teclado, tiene Promedios y Ajustes, y cierra con Escape devolviendo el foco", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es");
		const mas = barra(page).getByRole("button", { name: "Más", exact: true });
		await hidratado(mas);
		await mas.focus();
		await page.keyboard.press("Enter");
		const dialogo = page.getByRole("dialog", { name: "Más secciones" });
		await expect(dialogo).toBeVisible();
		await expect(dialogo).toHaveAttribute("aria-modal", "true");
		await expect(mas).toHaveAttribute("aria-expanded", "true");
		await expect(
			dialogo.getByRole("link", { name: "Promedios" }),
		).toBeVisible();
		await expect(
			dialogo.getByRole("button", { name: "Ajustes" }),
		).toBeVisible();

		// La trampa de foco da la vuelta dentro del panel.
		for (let i = 0; i < 6; i++) {
			await page.keyboard.press("Tab");
			expect(
				await page.evaluate(
					() => !!document.activeElement?.closest("[role=dialog]"),
				),
			).toBe(true);
		}

		await page.keyboard.press("Escape");
		await expect(dialogo).toBeHidden();
		await expect(mas).toBeFocused();
		await expect(mas).toHaveAttribute("aria-expanded", "false");
	});

	test("Mas > Promedios navega y marca Mas como activo", async ({ page }) => {
		await page.goto("/es");
		const mas = barra(page).getByRole("button", { name: "Más", exact: true });
		await hidratado(mas);
		await mas.click();
		await page.getByRole("link", { name: "Promedios" }).click();
		await expect(page).toHaveURL(/\/es\/ar\/liga-profesional\/promedios/);
		await expect(page.getByRole("dialog")).toHaveCount(0);
		await expect(mas).toHaveClass(/bnav-item-on/);
	});

	test("Ajustes desde Mas: sin seccion Inicio, y al cerrar el foco vuelve a Mas", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es");
		// El FAB de ajustes no se muestra en el celular.
		await expect(
			page.getByRole("button", { name: "Abrir ajustes" }),
		).toBeHidden();
		const mas = barra(page).getByRole("button", { name: "Más", exact: true });
		await hidratado(mas);
		await mas.click();
		await page.getByRole("button", { name: "Ajustes", exact: true }).click();
		const dialogo = page.getByRole("dialog", { name: "Ajustes" });
		await expect(dialogo).toBeVisible();
		await expect(dialogo.getByRole("heading", { name: "Tema" })).toBeVisible();
		await expect(dialogo.getByRole("heading", { name: "Inicio" })).toHaveCount(
			0,
		);
		await page.keyboard.press("Escape");
		await expect(dialogo).toBeHidden();
		await expect(mas).toBeFocused();
	});

	test("no tapa el final de la pagina: el pie queda por encima de la barra", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es");
		const nav = barra(page);
		await hidratado(nav.getByRole("button", { name: "Más", exact: true }));
		await page.mouse.wheel(0, 20000);
		await expect(nav).toHaveAttribute("data-visible", "false");
		await page.waitForTimeout(300);
		// Al final de la pagina, el ultimo texto del pie queda por encima del lugar
		// que ocupa la barra cuando esta visible.
		const { texto, barraArriba } = await page.evaluate(() => {
			const p = [...document.querySelectorAll("footer p")].at(-1);
			const nav = document.querySelector<HTMLElement>(".bnav");
			return {
				texto: p?.getBoundingClientRect().bottom ?? 0,
				barraArriba: window.innerHeight - 12 - (nav?.offsetHeight ?? 0),
			};
		});
		expect(texto).toBeLessThanOrEqual(barraArriba);
	});

	test("se oculta al bajar y reaparece al subir", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es");
		const nav = barra(page);
		await hidratado(nav.getByRole("button", { name: "Más", exact: true }));
		await page.mouse.wheel(0, 1500);
		await expect(nav).toHaveAttribute("data-visible", "false");
		await page.mouse.wheel(0, -300);
		await expect(nav).toHaveAttribute("data-visible", "true");
	});

	test("sin scroll horizontal", async ({ page }) => {
		for (const ancho of [360, 390]) {
			await page.setViewportSize({ width: ancho, height: 800 });
			await page.goto("/es");
			expect(
				await page.evaluate(
					() =>
						document.documentElement.scrollWidth <=
						document.documentElement.clientWidth,
				),
			).toBe(true);
		}
	});
});

test.describe("barra inferior: tablet y escritorio", () => {
	test("en 1280 no hay barra inferior y sigue el menu superior", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		const nav = barra(page);
		await expect(nav).toHaveCount(1);
		await expect(nav.getByRole("link")).toHaveCount(6);
		await expect(
			nav.getByRole("link", { name: "Inicio", exact: true }),
		).toHaveAttribute("aria-current", "page");
		await expect(page.locator(".bnav")).toBeHidden();
		await expect(
			page.getByRole("button", { name: "Abrir ajustes" }),
		).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Más", exact: true }),
		).toHaveCount(0);
	});

	test("en 800 hay barra inferior y Ajustes conserva la seccion Inicio", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.setViewportSize({ width: 800, height: 900 });
		await page.goto("/es");
		await expect(page.locator(".bnav")).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Abrir ajustes" }),
		).toBeHidden();
		const mas = page.getByRole("button", { name: "Más", exact: true });
		await hidratado(mas);
		await mas.click();
		await page.getByRole("button", { name: "Ajustes", exact: true }).click();
		const dialogo = page.getByRole("dialog", { name: "Ajustes" });
		await expect(
			dialogo.getByRole("heading", { name: "Inicio" }),
		).toBeVisible();
	});
});
