import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { EQUIPOS_LISTADOS } from "./datos";

/**
 * Regresion: la carta ACTIVA del carrusel de /equipos queda centrada en el area
 * visible (las del medio) y solo la primera y la ultima se alinean al margen del
 * contenido (sin hueco). Usa todas las cartas reales como produccion (30 de la LPF y, con la Libertadores publicada, 70). Un cambio que
 * descentre la activa (como el foco lineal del PR #128) rompe este archivo.
 */
const N = EQUIPOS_LISTADOS.length;
const TOL = 2;
const CAPTURAS = process.env.E2E_CAPTURAS_DIR;

/** Espera a que el scroll deje de moverse (varios frames seguidos iguales). */
async function reposo(page: Page) {
	await page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				const el = document.querySelector(".tcar") as HTMLElement;
				let last = -1;
				let quiet = 0;
				const tick = () => {
					if (el.scrollLeft === last) quiet++;
					else {
						quiet = 0;
						last = el.scrollLeft;
					}
					if (quiet >= 8) resolve();
					else requestAnimationFrame(tick);
				};
				requestAnimationFrame(tick);
			}),
	);
}

/** Posiciones de la carta `i` y centro del area visible del carrusel. */
async function medir(page: Page, i: number) {
	return page.evaluate((idx) => {
		const ul = document.querySelector(".tcar") as HTMLElement;
		const r = ul.getBoundingClientRect();
		const b = (ul.children[idx] as HTMLElement).getBoundingClientRect();
		return {
			centro: b.left + b.width / 2,
			izq: b.left,
			der: b.right,
			vista: r.left + ul.clientWidth / 2,
			ancho: ul.clientWidth,
		};
	}, i);
}

async function esperarActiva(page: Page, i: number) {
	// El anuncio (aria-live) solo arranca con la primera interaccion.
	if (i > 0 || (await page.locator("p[aria-live]").textContent()))
		await expect(page.locator("p[aria-live]")).toHaveText(
			new RegExp(`^Carta ${i + 1} de ${N}: `),
		);
	await reposo(page);
}

/** Margen del contenido: max-w-6xl (72rem) centrado + 1rem de padding. */
const margenContenido = (ancho: number) =>
	Math.max(16, (ancho - 72 * 16) / 2 + 16);

for (const ancho of [1440, 1920, 390]) {
	test.describe(`equipos: la activa queda centrada (${ancho})`, () => {
		test.use({ viewport: { width: ancho, height: 900 } });

		test("recorre todas las cartas con la flecha siguiente", async ({
			page,
		}) => {
			// ~0,5 s por carta: con la Libertadores publicada son 70 (el limite por defecto es 30 s).
			test.setTimeout(Math.max(30_000, N * 1_500));
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es/equipos");
			await expect(page.locator(".tcar > li")).toHaveCount(N);
			await page.locator(".tc-flip").first().focus();
			const margen = margenContenido(ancho);
			const filas: string[] = [];
			const fallas: string[] = [];
			for (let i = 0; i < N; i++) {
				if (i > 0) await page.keyboard.press("ArrowRight");
				await esperarActiva(page, i);
				const m = await medir(page, i);
				const desvio = Math.round((m.centro - m.vista) * 10) / 10;
				filas.push(`${ancho}\t${i}\t${desvio}`);
				if (CAPTURAS && [0, 1, 15, 28, 29].includes(i)) {
					mkdirSync(CAPTURAS, { recursive: true });
					await page.screenshot({
						path: `${CAPTURAS}/${process.env.E2E_CAPTURAS_TAG ?? "despues"}-${ancho}-${String(i).padStart(2, "0")}.png`,
					});
				}
				if (ancho < 1024 || (i >= 2 && i <= N - 3)) {
					if (Math.abs(desvio) > TOL)
						fallas.push(`indice ${i}: desvio ${desvio}`);
				} else if (i === 0) {
					if (Math.abs(m.izq - margen) > TOL)
						fallas.push(`primera: izq ${m.izq}, margen ${margen}`);
				} else if (i === N - 1) {
					if (Math.abs(m.der - (ancho - margen)) > TOL)
						fallas.push(`ultima: der ${m.der}, esperado ${ancho - margen}`);
				}
			}
			if (CAPTURAS) {
				mkdirSync(CAPTURAS, { recursive: true });
				writeFileSync(
					`${CAPTURAS}/mediciones-${process.env.E2E_CAPTURAS_TAG ?? "despues"}-${ancho}.tsv`,
					filas.join("\n"),
				);
			}
			expect(fallas).toEqual([]);
			await expect(
				page.getByRole("button", { name: "Carta siguiente" }),
			).toHaveAttribute("aria-disabled", "true");
		});
	});
}

test.describe("equipos: centrado con End, Home y click (1440)", () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test("End, Home y la transicion de la segunda carta", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es/equipos");
		await page.locator(".tc-flip").first().focus();
		const margen = margenContenido(1440);

		await page.keyboard.press("End");
		await esperarActiva(page, N - 1);
		const fin = await medir(page, N - 1);
		expect(Math.abs(fin.der - (1440 - margen))).toBeLessThanOrEqual(TOL);
		await expect(
			page.getByRole("button", { name: "Carta anterior" }),
		).not.toHaveAttribute("aria-disabled", "true");

		await page.keyboard.press("ArrowLeft");
		await esperarActiva(page, N - 2);
		await page.keyboard.press("ArrowLeft");
		await esperarActiva(page, N - 3);
		const m = await medir(page, N - 3);
		expect(Math.abs(m.centro - m.vista)).toBeLessThanOrEqual(TOL);

		await page.keyboard.press("Home");
		await esperarActiva(page, 0);
		const ini = await medir(page, 0);
		expect(Math.abs(ini.izq - margen)).toBeLessThanOrEqual(TOL);

		// La segunda es la transicion: entre el margen y el centro.
		await page.keyboard.press("ArrowRight");
		await esperarActiva(page, 1);
		const seg = await medir(page, 1);
		const desvio = seg.centro - seg.vista;
		expect(desvio).toBeLessThan(-TOL);
		// Medio camino (~186px a la izquierda del centro), no pegada al margen ni centrada.
		expect(desvio).toBeGreaterThan(-seg.ancho / 4);
	});

	test("click en una vecina la centra sin darla vuelta, en medio de la lista", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		await page.locator(".tc-flip").first().focus();
		for (let i = 1; i <= 10; i++) {
			await page.keyboard.press("ArrowRight");
			await esperarActiva(page, i);
		}
		const items = page.locator(".tcar > li");
		await items.nth(11).click({ position: { x: 20, y: 20 } });
		await esperarActiva(page, 11);
		const m = await medir(page, 11);
		expect(Math.abs(m.centro - m.vista)).toBeLessThanOrEqual(TOL);
		await expect(items.nth(11).locator(".tc")).toHaveAttribute(
			"data-flipped",
			"false",
		);
		// Y una anterior, hacia atras.
		await items.nth(10).click({ position: { x: 20, y: 20 } });
		await esperarActiva(page, 10);
		const a = await medir(page, 10);
		expect(Math.abs(a.centro - a.vista)).toBeLessThanOrEqual(TOL);
	});
});
