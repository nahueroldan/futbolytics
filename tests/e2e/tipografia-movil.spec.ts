import { expect, type Page, test } from "@playwright/test";
import { DIA_TERMINADO, EQUIPOS, EQUIPOS_LISTADOS } from "./datos";

/**
 * Tipografia movil: NINGUN texto visible baja de 12px a 360, 390 y 430, y el
 * documento nunca es mas ancho que el viewport. Excepciones documentadas: el
 * texto `sr-only` (solo para lectores) y lo que no se ve (display none,
 * visibility hidden, la cara de una carta que queda atras).
 */
const ANCHOS = [360, 390, 430];
const PISO = 12;

/** Textos visibles con font-size < PISO (sin sr-only ni ocultos). */
async function textosChicos(page: Page) {
	return page.evaluate((piso) => {
		const out: string[] = [];
		const walker = document.createTreeWalker(
			document.body,
			NodeFilter.SHOW_TEXT,
		);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const text = (n.textContent ?? "").trim();
			const el = n.parentElement;
			if (!text || !el) continue;
			if (el.closest("script, style, noscript, .sr-only, [hidden]")) continue;
			const cs = getComputedStyle(el);
			if (cs.display === "none" || cs.visibility === "hidden") continue;
			if (!el.getClientRects().length) continue;
			const fs = Number.parseFloat(cs.fontSize);
			if (fs < piso) {
				out.push(
					`${fs}px ${el.tagName.toLowerCase()}.${el.className} "${text.slice(0, 30)}"`,
				);
			}
		}
		return out;
	}, PISO);
}

async function sinOverflow(page: Page, ancho: number) {
	const m = await page.evaluate(() => ({
		doc: document.documentElement.scrollWidth,
		cli: document.documentElement.clientWidth,
		body: document.body.scrollWidth,
	}));
	expect(m.cli).toBe(ancho);
	expect(m.doc).toBe(ancho);
	expect(m.body).toBeLessThanOrEqual(ancho);
}

async function revisar(page: Page, ancho: number) {
	await page.evaluate(() => document.fonts.ready);
	expect(await textosChicos(page)).toEqual([]);
	await sinOverflow(page, ancho);
}

for (const ancho of ANCHOS) {
	test.describe(`tipografia movil: piso de 12px (${ancho})`, () => {
		test.use({ viewport: { width: ancho, height: 800 } });
		test.describe.configure({ timeout: 90_000 });

		test("inicio, tablas y llaves", async ({ page }) => {
			for (const ruta of [
				"/es",
				"/es/tablas",
				"/es/tablas/anual",
				"/es/promedios",
				"/es/llaves",
				"/es/fixture",
				`/es/fixture/dia/${DIA_TERMINADO}`,
			]) {
				await page.goto(ruta);
				await revisar(page, ancho);
			}
		});

		test("inicio con el banner dado vuelta", async ({ page }) => {
			await page.goto("/es");
			const volteable = page
				.locator('.bn-flip button[aria-pressed="false"]')
				.first();
			if (await volteable.count()) {
				await volteable.click();
				await expect(
					page.locator('.bn-flip button[aria-pressed="true"]').first(),
				).toBeVisible();
				await page.waitForTimeout(700);
				await revisar(page, ancho);
			}
		});

		test("equipos: frente, dorso y nombres de los 30 equipos", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es/equipos");
			await expect(page.locator(".tcar > li")).toHaveCount(
				EQUIPOS_LISTADOS.length,
			);
			await revisar(page, ancho);
			// Ningun nombre (frente ni dorso) desborda su caja: sin recorte ni elipsis.
			const desbordes = await page.evaluate(() => {
				const out: string[] = [];
				for (const el of document.querySelectorAll<HTMLElement>(".tc-name")) {
					if (el.scrollWidth > el.clientWidth + 0.5)
						out.push(
							`${el.textContent}: ${el.scrollWidth} > ${el.clientWidth}`,
						);
					const fs = Number.parseFloat(getComputedStyle(el).fontSize);
					if (fs < 12) out.push(`${el.textContent}: ${fs}px`);
				}
				return out;
			});
			expect(desbordes).toEqual([]);
			// Dorso de la primera carta.
			await page.locator('button[aria-pressed="false"]').first().click();
			await page.waitForTimeout(700);
			await revisar(page, ancho);
		});

		test("ficha con plantel abierto y formacion", async ({ page }) => {
			await page.goto(`/es/equipos/${EQUIPOS[2].slug}`);
			for (const d of await page.locator("details.sq-group").all()) {
				await d.locator("summary").first().click();
			}
			await revisar(page, ancho);
			await page.goto(`/es/equipos/${EQUIPOS[0].slug}`);
			await page.locator(".pc").first().click();
			await page.waitForTimeout(700);
			await revisar(page, ancho);
		});

		test("barra inferior y menu Mas", async ({ page }) => {
			await page.goto("/es/tablas");
			const nav = page.getByRole("navigation", { name: "Principal" });
			const item = nav.locator(".bnav-item").first();
			const fs = await item.evaluate((e) =>
				Number.parseFloat(getComputedStyle(e).fontSize),
			);
			expect(fs).toBeGreaterThanOrEqual(PISO);
			await nav.getByRole("button", { name: "Más", exact: true }).click();
			await page.waitForTimeout(500);
			await revisar(page, ancho);
		});

		test("el penal de la placa de resultados no se parte", async ({ page }) => {
			await page.goto(`/es/fixture/dia/${DIA_TERMINADO}`);
			const pen = page.locator(".mcard-date.num", { hasText: "pen." }).first();
			await expect(pen).toBeVisible();
			const m = await pen.evaluate((e) => {
				const r = document.createRange();
				r.selectNodeContents(e);
				return {
					lineas: new Set([...r.getClientRects()].map((c) => Math.round(c.top)))
						.size,
					ws: getComputedStyle(e).whiteSpace,
				};
			});
			expect(m.ws).toBe("nowrap");
			expect(m.lineas).toBe(1);
		});
	});
}
