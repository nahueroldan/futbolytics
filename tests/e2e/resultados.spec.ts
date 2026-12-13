import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, test } from "@playwright/test";
import { DIA_TERMINADO, rutaComp } from "./datos";

const RUTAS_CON_RESULTADOS = [
	{ nombre: "inicio", ruta: "/es" },
	{ nombre: "dia", ruta: rutaComp("es", "fixture", "dia", DIA_TERMINADO) },
];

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

test.describe("resultados integrados en la mcard", () => {
	for (const { nombre, ruta } of RUTAS_CON_RESULTADOS) {
		test(`el detalle se abre y se cierra con el teclado (${nombre})`, async ({
			page,
		}) => {
			await page.goto(ruta);
			const tarjeta = page
				.locator(".mcard-result")
				.filter({ hasText: "Juan Perez" })
				.first();
			const boton = tarjeta.getByRole("button", {
				name: "Ver detalle del partido",
			});
			const panel = tarjeta.locator(".mcard-detail");

			await expect(boton).toBeVisible();
			await expect(boton).toHaveAttribute("aria-expanded", "false");
			// Es 44px y sin texto visible: un icono dentro de la tarjeta.
			const caja = await boton.boundingBox();
			expect(caja?.width).toBeGreaterThanOrEqual(43.9);
			expect(caja?.height).toBeGreaterThanOrEqual(43.9);
			// Cerrado: el detalle no se ve ni se alcanza con Tab (inert).
			await expect(panel).toBeHidden();

			await hidratado(boton);
			await boton.focus();
			await page.keyboard.press("Enter");
			const abierto = tarjeta.getByRole("button", { name: "Ocultar detalle" });
			await expect(abierto).toHaveAttribute("aria-expanded", "true");
			await expect(abierto).toBeFocused();
			await expect(abierto).toHaveAttribute(
				"aria-controls",
				(await panel.getAttribute("id")) ?? "",
			);
			await expect(panel).toBeVisible();
			const lista = tarjeta.getByRole("list", {
				name: "Goles y tarjetas del partido",
			});
			await expect(lista).toContainText("Juan Perez");
			await expect(lista).toContainText("45+2'");
			await expect(
				lista.getByRole("img", { name: "Tarjeta amarilla" }),
			).toBeVisible();

			// Se despliega dentro de la misma carta (la placa se extiende).
			const carta = await tarjeta.boundingBox();
			const detalle = await panel.boundingBox();
			expect(detalle).not.toBeNull();
			expect(detalle?.y).toBeGreaterThanOrEqual((carta?.y ?? 0) - 1);
			expect((detalle?.y ?? 0) + (detalle?.height ?? 0)).toBeLessThanOrEqual(
				(carta?.y ?? 0) + (carta?.height ?? 0) + 1,
			);

			await page.keyboard.press("Space");
			await expect(
				tarjeta.getByRole("button", { name: "Ver detalle del partido" }),
			).toHaveAttribute("aria-expanded", "false");
			await expect(panel).toBeHidden();
		});
	}

	test("el resultado conserva marcador accesible, 'Final' visible y enlaces a los equipos", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "fixture", "dia", DIA_TERMINADO));
		const tarjeta = page.locator(".mcard-result").first();
		await expect(tarjeta.getByText("Final", { exact: true })).toBeVisible();
		await expect(tarjeta.locator(".mcard-vs .sr-only")).toContainText(/\d/);
		await expect(tarjeta.locator("a[href*='/equipos/']")).toHaveCount(2);
	});

	for (const tema of ["light", "dark"] as const) {
		test(`axe con el detalle abierto en tema ${tema}`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
				} catch {}
			}, tema);
			await page.goto(rutaComp("es", "fixture", "dia", DIA_TERMINADO));
			const boton = page
				.getByRole("button", { name: "Ver detalle del partido" })
				.first();
			await hidratado(boton);
			await boton.click();
			await expect(page.locator(".mcard-detail").first()).toBeVisible();
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(
				violations
					.filter((v) => v.impact === "serious" || v.impact === "critical")
					.map((v) => v.id),
			).toEqual([]);
		});
	}

	test("la grilla usa --cols desde 640px y una columna en movil", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto("/es");
		const grilla = page.locator(".results-grid").first();
		await expect(grilla).toBeVisible();
		await grilla.evaluate((el) => el.style.setProperty("--cols", "2"));
		const columnas = (el: Element) =>
			getComputedStyle(el).gridTemplateColumns.split(" ").length;
		expect(await grilla.evaluate(columnas)).toBe(2);
		await page.setViewportSize({ width: 390, height: 900 });
		expect(await grilla.evaluate(columnas)).toBe(1);
	});
});
