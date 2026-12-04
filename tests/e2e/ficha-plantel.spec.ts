import { expect, test } from "@playwright/test";
import { EQUIPOS } from "./datos";

const BOCA = `/es/equipos/${EQUIPOS[0].slug}`;
const LANUS = `/es/equipos/${EQUIPOS[3].slug}`;
const VACIO = `/es/equipos/${EQUIPOS[1].slug}`;

test.describe("ficha: ultima formacion", () => {
	test("muestra rival, resultado, formacion y los 11 titulares en orden de lectura", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const lineup = page.locator(".lineup");
		await expect(lineup).toBeVisible();
		await expect(lineup.locator(".lineup-vs")).toContainText("vs.");
		await expect(lineup.locator(".lineup-formation-value")).toHaveText(
			"4-2-3-1",
		);
		await expect(lineup.locator(".lineup-score")).toHaveAttribute(
			"aria-label",
			/Ganó 2 a 1/,
		);
		const items = lineup.locator(".pitch-players > li");
		await expect(items).toHaveCount(11);
		// Arquero primero, delantero al final; nombre, posicion y dorsal en el aria-label.
		await expect(items.first()).toHaveAttribute(
			"aria-label",
			/^Boca Jugador1, Arquero \(ARQ\), dorsal 1$/,
		);
		await expect(items.last()).toHaveAttribute(
			"aria-label",
			/Boca Jugador11, Delantero \(DC\), dorsal 11, 1 gol/,
		);
		// El pibote del 4-2-3-1: mediapunta (MCO) con gol.
		await expect(
			lineup.getByRole("listitem", { name: /MCO\), dorsal 9, 1 gol/ }),
		).toBeVisible();
		// Suplentes que entraron, con minuto.
		await expect(lineup.locator(".lineup-sub")).toHaveCount(2);
		await expect(lineup.locator(".lineup-sub").first()).toContainText("min 55");
		// Sin fotos: ninguna imagen de jugador en la cancha.
		await expect(lineup.locator(".pitch img")).toHaveCount(0);
	});

	test("3-5-2: cinco en la fila del medio y dos arriba", async ({ page }) => {
		await page.goto(LANUS);
		const lineup = page.locator(".lineup");
		await expect(lineup.locator(".lineup-formation-value")).toHaveText("3-5-2");
		const ys = await lineup
			.locator(".pitch-players > li")
			.evaluateAll((els) =>
				els.map((e) => Math.round(e.getBoundingClientRect().top)),
			);
		const filas = [...new Set(ys)].length;
		expect(filas).toBe(4); // arquero + 3 filas
	});

	test("sin alineacion: estado vacio claro (es y en)", async ({ page }) => {
		await page.goto(VACIO);
		await expect(page.getByText("Todavía no hay alineaciones")).toBeVisible();
		await expect(page.locator(".lineup")).toHaveCount(0);
		await page.goto(VACIO.replace("/es/", "/en/"));
		await expect(page.getByText("No line-ups yet")).toBeVisible();
	});

	test("ingles: encabezados traducidos", async ({ page }) => {
		await page.goto(BOCA.replace("/es/", "/en/"));
		await expect(
			page.getByRole("heading", { name: "Last line-up" }),
		).toBeVisible();
		await expect(page.locator(".pitch-players > li").first()).toHaveAttribute(
			"aria-label",
			/Goalkeeper \(GK\), shirt 1/,
		);
	});

	test("no hay scroll horizontal a 360px", async ({ page }) => {
		await page.setViewportSize({ width: 360, height: 800 });
		await page.goto(BOCA);
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth,
		);
		expect(over).toBe(false);
	});
});

test.describe("ficha: plantel", () => {
	test("escritorio: una tabla por posicion con stats y guion si no hay", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		for (const g of ["Arqueros", "Defensores", "Mediocampistas", "Delanteros"])
			await expect(
				squad.getByRole("heading", { name: new RegExp(g) }),
			).toBeVisible();
		const tablas = squad.getByRole("table");
		await expect(tablas).toHaveCount(4);
		// Jugador10: 2 partidos, 2 titular, 145 min, 1 gol, 1 roja.
		const fila = squad.getByRole("row", { name: /Boca Jugador10/ }).first();
		await expect(fila).toContainText("145");
		// Jugador16 nunca jugo: guiones.
		const sin = squad.getByRole("row", { name: /Boca Jugador16/ }).first();
		await expect(sin.getByText("Sin datos").first()).toBeAttached();
		// No se muestra nacionalidad.
		await expect(squad).not.toContainText(/nacionalidad|nationality/i);
		// La version movil no esta visible.
		await expect(squad.locator(".squad-cards").first()).toBeHidden();
	});

	test("movil: cartas apiladas sin tabla ni scroll horizontal", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		await expect(squad.getByRole("table")).toHaveCount(0);
		const cartas = squad.locator(".pcard");
		await expect(cartas.first()).toBeVisible();
		await expect(cartas).toHaveCount(16);
		await expect(cartas.first()).toContainText("Boca Jugador1");
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth,
		);
		expect(over).toBe(false);
	});

	test("movil: el boton de informacion abre la leyenda de las stats", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const boton = page.getByRole("button", {
			name: "Cómo se calculan las estadísticas",
		});
		await boton.scrollIntoViewIfNeeded();
		await boton.click();
		const dialogo = page.getByRole("dialog");
		await expect(dialogo).toContainText("alineaciones");
		await expect(dialogo).toContainText("Partidos jugados");
		await page.keyboard.press("Escape");
		await expect(dialogo).toHaveCount(0);
		await expect(boton).toBeFocused();
	});

	test("equipo sin plantel: mensaje claro", async ({ page }) => {
		await page.goto(VACIO);
		await expect(
			page.getByText("Todavía no cargamos el plantel de este equipo."),
		).toBeVisible();
	});
});
