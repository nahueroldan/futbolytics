import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { rutaComp } from "./datos";

const CLAVE = "futbolytics:home-layout";

/** Espera la hidratacion de React: antes de ella el boton no responde. */
async function hidratado(boton: Locator) {
	await expect
		.poll(() =>
			boton.evaluate((el) =>
				Object.keys(el).some((k) => k.startsWith("__reactProps")),
			),
		)
		.toBe(true);
}

/** Cantidad de columnas reales de una grilla (el computed devuelve una pista por columna). */
function columnas(grilla: Locator) {
	return grilla.evaluate(
		(el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
	);
}

/** Abre Ajustes: el FAB desde 1024px; en menos, "Mas" > "Ajustes" de la barra inferior. */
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

const resultados = (page: Page) => page.locator("ul.results-grid");
const proximos = (page: Page) => page.locator("ul.upcoming-grid");

test.describe("distribucion del inicio (Ajustes > Inicio)", () => {
	test("elegir 3 columnas en 1280, persiste tras recargar sin salto y se restablece", async ({
		page,
	}) => {
		// Sin la animacion de entrada del panel (mide el tamano real de las opciones).
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		await expect(resultados(page)).toBeVisible();
		expect(await columnas(resultados(page))).toBe(1);

		const dialogo = await abrirAjustes(page);
		const grupo = dialogo.getByRole("radiogroup", {
			name: "Últimos resultados",
		});
		// Tres opciones de 44px, una sola marcada.
		await expect(grupo.getByRole("radio")).toHaveCount(3);
		await expect(
			grupo.getByRole("radio", { name: "1 columna" }),
		).toHaveAttribute("aria-checked", "true");
		for (const r of await grupo.getByRole("radio").all()) {
			const caja = await r.boundingBox();
			expect(caja?.width).toBeGreaterThanOrEqual(43.9);
			expect(caja?.height).toBeGreaterThanOrEqual(43.9);
		}

		await grupo.getByRole("radio", { name: "3 columnas" }).click();
		await expect(
			grupo.getByRole("radio", { name: "3 columnas" }),
		).toHaveAttribute("aria-checked", "true");
		await expect(page.getByRole("status")).toHaveText(
			"Últimos resultados: 3 columnas",
		);
		await expect.poll(() => columnas(resultados(page))).toBe(3);
		await expect(page.locator("html")).toHaveAttribute(
			"data-home-results",
			"3",
		);
		expect(
			JSON.parse(
				(await page.evaluate((k) => localStorage.getItem(k), CLAVE)) ?? "null",
			),
		).toMatchObject({ v: 1, results: 3 });

		// Recarga: el atributo ya esta en <html> en domcontentloaded (antes del primer
		// paint y de hidratar) y la grilla ya tiene 3 columnas, sin salto.
		await page.reload({ waitUntil: "domcontentloaded" });
		await expect(page.locator("html")).toHaveAttribute(
			"data-home-results",
			"3",
		);
		expect(await columnas(resultados(page))).toBe(3);

		// Restablecer vuelve a 1 columna y borra la clave.
		const dialogo2 = await abrirAjustes(page);
		await dialogo2.getByRole("button", { name: "Restablecer" }).click();
		await expect.poll(() => columnas(resultados(page))).toBe(1);
		await expect(page.locator("html")).toHaveAttribute(
			"data-home-results",
			"1",
		);
		expect(
			await page.evaluate((k) => localStorage.getItem(k), CLAVE),
		).toBeNull();
		await expect(
			dialogo2.getByRole("button", { name: "Restablecer" }),
		).toHaveAttribute("aria-disabled", "true");
	});

	test("proximos partidos: columnas elegidas y Automatico", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		const auto = await columnas(proximos(page));
		const dialogo = await abrirAjustes(page);
		const grupo = dialogo.getByRole("radiogroup", {
			name: "Próximos partidos",
		});
		await expect(grupo.getByRole("radio")).toHaveCount(4);
		await grupo.getByRole("radio", { name: "1 columna" }).click();
		await expect.poll(() => columnas(proximos(page))).toBe(1);
		await grupo.getByRole("radio", { name: "Automático" }).click();
		await expect.poll(() => columnas(proximos(page))).toBe(auto);
		await expect(page.locator("html")).not.toHaveAttribute(
			"data-home-upcoming",
			/.+/,
		);
	});

	test("el grupo se navega con flechas (tabindex itinerante)", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		const dialogo = await abrirAjustes(page);
		const grupo = dialogo.getByRole("radiogroup", {
			name: "Últimos resultados",
		});
		const uno = grupo.getByRole("radio", { name: "1 columna" });
		await uno.focus();
		await expect(uno).toHaveAttribute("tabindex", "0");
		await expect(
			grupo.getByRole("radio", { name: "2 columnas" }),
		).toHaveAttribute("tabindex", "-1");
		await page.keyboard.press("ArrowRight");
		const dos = grupo.getByRole("radio", { name: "2 columnas" });
		await expect(dos).toBeFocused();
		await expect(dos).toHaveAttribute("aria-checked", "true");
		await expect.poll(() => columnas(resultados(page))).toBe(2);
		await page.keyboard.press("End");
		await expect(
			grupo.getByRole("radio", { name: "3 columnas" }),
		).toBeFocused();
		await page.keyboard.press("ArrowRight");
		await expect(uno).toBeFocused();
	});

	test("en 390 siempre 1 columna aunque haya preferencia guardada", async ({
		page,
	}) => {
		await page.addInitScript(
			([k]) => {
				try {
					localStorage.setItem(k, '{"v":1,"results":3,"upcoming":3}');
				} catch {}
			},
			[CLAVE],
		);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/es");
		await expect(page.locator("html")).toHaveAttribute(
			"data-home-results",
			"3",
		);
		expect(await columnas(resultados(page))).toBe(1);
		expect(await columnas(proximos(page))).toBe(1);
		// Sin scroll horizontal.
		expect(
			await page.evaluate(
				() =>
					document.documentElement.scrollWidth <=
					document.documentElement.clientWidth,
			),
		).toBe(true);
		// En el celular Ajustes no tiene la seccion Inicio (ni el aviso de 640 px).
		const dialogo = await abrirAjustes(page);
		await expect(dialogo.getByRole("heading", { name: "Inicio" })).toHaveCount(
			0,
		);
		await expect(dialogo.getByText(/Solo desde 640 px/)).toHaveCount(0);
	});

	test("valor corrupto en localStorage: defaults, sin romper", async ({
		page,
	}) => {
		await page.addInitScript(
			([k]) => {
				try {
					localStorage.setItem(k, "{no es json");
				} catch {}
			},
			[CLAVE],
		);
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		await expect(page.locator("html")).not.toHaveAttribute(
			"data-home-results",
			/.+/,
		);
		expect(await columnas(resultados(page))).toBe(1);
	});

	test("la seccion Inicio solo aparece en el inicio", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(rutaComp("es", "tablas"));
		const dialogo = await abrirAjustes(page);
		await expect(dialogo.getByRole("heading", { name: "Inicio" })).toHaveCount(
			0,
		);
	});
});

for (const tema of ["light", "dark"] as const) {
	for (const ancho of [360, 390, 1280] as const) {
		test(`axe: Ajustes > Inicio abierto en tema ${tema} a ${ancho}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: ancho, height: 900 });
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
					localStorage.setItem(
						"futbolytics:home-layout",
						'{"v":1,"results":2,"upcoming":"auto"}',
					);
				} catch {}
			}, tema);
			await page.goto("/es");
			await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
			const dialogo = await abrirAjustes(page);
			// Sin seccion Inicio en el celular (<640px).
			await expect(
				dialogo.getByRole("heading", { name: "Inicio" }),
			).toHaveCount(ancho >= 640 ? 1 : 0);
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(
				violations
					.filter((v) => v.impact === "serious" || v.impact === "critical")
					.map((v) => ({
						regla: v.id,
						nodos: v.nodes.map((n) => n.target.join(" ")),
					})),
			).toEqual([]);
		});
	}
}
