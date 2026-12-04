import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, test } from "@playwright/test";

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

/** Pagina, boton de info, titulo del dialogo y un texto que solo vive en el contenido. */
const CASOS = [
	{
		nombre: "tablas",
		ruta: "/es/tablas",
		boton: "Cómo leer esta tabla",
		titulo: "Cómo leer esta tabla",
		texto: /Empate en puntos, diferencia y goles/,
	},
	{
		nombre: "estadisticas",
		ruta: "/es/estadisticas",
		boton: "Cómo leer esta tabla",
		titulo: "Cómo leer esta tabla",
		texto: /Tocá un encabezado para ordenar/,
	},
	{
		nombre: "llaves",
		ruta: "/es/llaves",
		boton: "Cómo leer el cuadro",
		titulo: "Cómo leer el cuadro",
		texto: /No guardamos los penales/,
	},
	{
		nombre: "ficha",
		ruta: "/es/equipos/boca-juniors",
		boton: "Cómo se calcula esta tabla",
		titulo: "Cómo se calcula esta tabla",
		texto: /Incluye todos los partidos de la temporada/,
	},
] as const;

test.describe("InfoDialog en movil (390px)", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

	for (const c of CASOS) {
		test(`${c.nombre}: el boton abre el dialogo, Escape lo cierra y el foco vuelve`, async ({
			page,
		}) => {
			await page.goto(c.ruta);
			const boton = page.getByRole("button", { name: c.boton });
			await expect(boton).toBeVisible();
			await expect(boton).toHaveAttribute("aria-haspopup", "dialog");
			const caja = await boton.boundingBox();
			// Tolerancia de 1px: la pagina entra con una animacion de transform.
			expect(caja?.width).toBeGreaterThanOrEqual(43);
			expect(caja?.height).toBeGreaterThanOrEqual(43);
			// La leyenda no esta visible ni en el DOM accesible fuera del dialogo.
			await expect(page.getByText(c.texto).locator("visible=true")).toHaveCount(
				0,
			);
			await expect(page.getByRole("dialog")).toHaveCount(0);

			await hidratado(boton);
			await boton.click();
			const dialogo = page.getByRole("dialog", { name: c.titulo });
			await expect(dialogo).toBeVisible();
			await expect(boton).toHaveAttribute("aria-expanded", "true");
			// El contenido esta dentro del dialogo y es la unica copia visible.
			await expect(dialogo.getByText(c.texto)).toBeVisible();
			await expect(page.getByText(c.texto).locator("visible=true")).toHaveCount(
				1,
			);
			// El foco quedo dentro del dialogo (modal).
			expect(
				await page.evaluate(() => document.activeElement?.closest("dialog")),
			).not.toBeNull();

			await page.keyboard.press("Escape");
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await expect(boton).toBeFocused();
			await expect(page.getByText(c.texto).locator("visible=true")).toHaveCount(
				0,
			);
		});
	}

	test("tablas: el boton Cerrar y el scrim tambien cierran", async ({
		page,
	}) => {
		await page.goto("/es/tablas");
		const boton = page.getByRole("button", { name: "Cómo leer esta tabla" });
		await hidratado(boton);
		await boton.click();
		await page
			.getByRole("dialog")
			.getByRole("button", { name: "Cerrar", exact: true })
			.click();
		await expect(page.getByRole("dialog")).toHaveCount(0);
		await expect(boton).toBeFocused();

		await boton.click();
		await expect(page.getByRole("dialog")).toBeVisible();
		// Clic en el scrim: arriba del dialogo, que es una hoja inferior.
		await page.mouse.click(195, 40);
		await expect(page.getByRole("dialog")).toHaveCount(0);
	});

	for (const tema of ["light", "dark"] as const) {
		test(`axe con el dialogo abierto en tablas (${tema})`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
				} catch {}
			}, tema);
			await page.goto("/es/tablas");
			const boton = page.getByRole("button", { name: "Cómo leer esta tabla" });
			await hidratado(boton);
			await boton.click();
			await expect(page.getByRole("dialog")).toBeVisible();
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(
				violations
					.filter((v) => v.impact === "serious" || v.impact === "critical")
					.map((v) => v.id),
			).toEqual([]);
		});
	}

	test("tablas: queda visible la linea esencial de la leyenda", async ({
		page,
	}) => {
		await page.goto("/es/tablas");
		await expect(
			page.getByText(/Verde: los primeros 2 de cada zona/),
		).toBeVisible();
	});
});

test.describe("InfoDialog en escritorio (1280px)", () => {
	test.use({ viewport: { width: 1280, height: 900 } });

	for (const c of CASOS) {
		test(`${c.nombre}: el contenido sigue visible y no hay boton`, async ({
			page,
		}) => {
			await page.goto(c.ruta);
			await expect(page.getByText(c.texto)).toBeVisible();
			await expect(page.getByRole("button", { name: c.boton })).toHaveCount(0);
			await expect(page.getByRole("dialog")).toHaveCount(0);
		});
	}
});
