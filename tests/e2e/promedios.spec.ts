import { expect, type Page, test } from "@playwright/test";
import { EQUIPOS, rutaComp } from "./datos";

/**
 * /promedios con la base E2E (ver PROMEDIOS_TOTALES en datos.ts). De mejor a
 * peor promedio: boca 1,716 (103/60, truncado); lanus 1,267; san-lorenzo 1,030 (ascendido);
 * estudiantes e independiente 1,000 (EMPATE, posicion 4); newells 0,819 (50/61 = 0,8196: truncado)
 * (zona de descenso, by_promedio = 1). Godoy Cruz tiene totales pero no juega
 * 2026: no aparece.
 */
const [BOCA, ESTUDIANTES, INDEPENDIENTE, LANUS, NEWELLS, SAN_LORENZO] =
	EQUIPOS.map((e) => e.slug);

const fila = (page: Page, slug: string) =>
	page.locator(`tbody tr:has(a[href$="/equipos/${slug}"])`);

test.describe("promedios", () => {
	test("carga, ordena por promedio y formatea con 3 decimales", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		await expect(page.locator("h1")).toHaveText("Promedios");
		await expect(page.locator("main")).toContainText(
			"Promedio = puntos ÷ partidos jugados en las últimas 3 temporadas (2024 a 2026)",
		);
		const slugs = await page
			.locator("tbody tr:not(.cutline) a.team-link")
			.evaluateAll((as) =>
				as.map((a) => (a as HTMLAnchorElement).pathname.split("/").pop()),
			);
		expect(slugs.slice(0, 3)).toEqual([BOCA, LANUS, SAN_LORENZO]);
		expect(new Set(slugs.slice(3, 5))).toEqual(
			new Set([ESTUDIANTES, INDEPENDIENTE]),
		);
		expect(slugs[5]).toBe(NEWELLS);
		expect(slugs).toHaveLength(6);
		await expect(fila(page, BOCA)).toContainText("1,716");
		await expect(fila(page, BOCA)).toContainText("103");
		await expect(fila(page, BOCA)).toContainText("45/27");
		await expect(fila(page, NEWELLS)).toContainText("0,819");
		await expect(page.locator("tbody")).not.toContainText("Godoy Cruz");
	});

	test("zona de descenso: casillero, flecha, etiqueta en la linea de corte y texto para lectores", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		const zona = fila(page, NEWELLS);
		await expect(zona).toHaveClass(/tone-relegation/);
		await expect(zona.locator(".pos-chip")).toBeVisible();
		await expect(zona.locator("svg")).toBeVisible();
		await expect(zona.locator(".sr-only").first()).toContainText(
			"zona de descenso por promedio",
		);
		const corte = page.locator("tr.cutline .cutline-label");
		await expect(corte).toHaveText("Descenso por promedio: último");
		await expect(fila(page, BOCA)).not.toHaveClass(/tone-relegation/);
	});

	test("empate exacto: misma posicion con '=' y ascendido marcado", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		for (const s of [ESTUDIANTES, INDEPENDIENTE]) {
			const f = fila(page, s);
			await expect(f.locator(".pos-chip")).toContainText("4");
			await expect(f.locator(".pos-chip")).toContainText("=");
			await expect(f.locator(".pos-chip .sr-only")).toHaveText(
				"(empatado en promedio)",
			);
		}
		await expect(fila(page, SAN_LORENZO).locator(".avg-tag")).toHaveText("ASC");
		await expect(fila(page, SAN_LORENZO)).toContainText(
			"Ascendido: solo cuenta lo jugado",
		);
		await expect(fila(page, BOCA).locator(".avg-tag")).toHaveCount(0);
	});

	test("reglamento con fuente y aviso de reglas en verificacion; atribucion de datos", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		const nota = page.getByRole("note");
		await expect(nota).toContainText(
			"Reglamento: 1 descenso por promedio y 1 por tabla anual.",
		);
		await expect(nota).toContainText("Reglas en verificación");
		await expect(nota.getByRole("link", { name: "Fuente" })).toHaveAttribute(
			"href",
			/^https:\/\//,
		);
		// No se afirma como se combinan los dos descensos.
		await expect(page.locator("main")).not.toContainText(/mismo equipo|doble/i);
		// El criterio de desempate no esta verificado: no se afirma.
		await expect(page.locator("main")).not.toContainText(/cancha neutral/i);
		await expect(page.locator("main")).toContainText(
			"resultados de ESPN (fuente no oficial)",
		);
	});

	test("en ingles: textos y decimal con punto", async ({ page }) => {
		await page.goto(rutaComp("en", "promedios"));
		await expect(page.locator("h1")).toHaveText("Averages");
		await expect(page.getByRole("note")).toContainText(
			"Rules under verification",
		);
		await expect(fila(page, BOCA)).toContainText("1.716");
		await expect(page.locator("tr.cutline .cutline-label")).toHaveText(
			"Relegation by average: bottom 1",
		);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			/\/en\/ar\/liga-profesional\/promedios$/,
		);
	});

	test("hreflang y titulo en es", async ({ page }) => {
		await page.goto(rutaComp("es", "promedios"));
		await expect(page).toHaveTitle(/Promedios del descenso/);
		await expect(
			page.locator("link[rel=alternate][hreflang=en]"),
		).toHaveAttribute("href", /\/en\/ar\/liga-profesional\/promedios$/);
		await expect(
			page.locator("link[rel=alternate][hreflang=x-default]"),
		).toHaveCount(1);
	});

	test("equipo favorito: fila resaltada y tema del equipo heredado por la tabla", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.addInitScript((s) => {
			try {
				localStorage.setItem("futbolytics:favorite-team", s);
				localStorage.setItem("futbolytics:theme", "light");
			} catch {}
		}, INDEPENDIENTE);
		await page.goto(rutaComp("es", "promedios"));
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			INDEPENDIENTE,
		);
		const fav = fila(page, INDEPENDIENTE);
		await expect(fav).toHaveClass(/is-favorite/);
		// Cebra del tema: dos filas no favoritas consecutivas con fondo distinto.
		const fondos = await page
			.locator("tbody tr:not(.cutline):not(.is-favorite) > td:nth-child(3)")
			.evaluateAll((tds) =>
				tds.slice(0, 2).map((td) => getComputedStyle(td).backgroundColor),
			);
		expect(fondos[0]).not.toBe(fondos[1]);
		// La zona de descenso sigue marcada con el tema puesto.
		await expect(fila(page, NEWELLS).locator(".pos-chip")).toBeVisible();
		await expect(page.locator("tr.cutline .cutline-label")).toBeVisible();
	});

	for (const ancho of [360, 390, 1280]) {
		test(`a ${ancho}px: sin overflow y sin texto menor a 12px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: ancho, height: 900 });
			await page.goto(rutaComp("es", "promedios"));
			await page.evaluate(() => document.fonts.ready);
			const m = await page.evaluate(() => {
				const sc = document.querySelector(".tbl-scroll") as HTMLElement;
				const chicos: string[] = [];
				const w = document.createTreeWalker(
					document.body,
					NodeFilter.SHOW_TEXT,
				);
				for (let n = w.nextNode(); n; n = w.nextNode()) {
					const el = n.parentElement;
					if (!el || !(n.textContent ?? "").trim()) continue;
					if (el.closest("script, style, noscript, .sr-only, .bnav")) continue;
					const cs = getComputedStyle(el);
					if (cs.display === "none" || cs.visibility === "hidden") continue;
					if (!el.getClientRects().length) continue;
					if (Number.parseFloat(cs.fontSize) < 12)
						chicos.push(`${cs.fontSize} ${el.className}`);
				}
				return {
					doc: document.documentElement.scrollWidth,
					scroll: sc.scrollWidth - sc.clientWidth,
					chicos,
				};
			});
			expect(m.doc).toBe(ancho);
			// La tabla entra sin scroll horizontal ni en 360px.
			expect(m.scroll).toBeLessThanOrEqual(1);
			expect(m.chicos).toEqual([]);
			if (ancho < 640) {
				// En movil las columnas por temporada se reemplazan por el desglose bajo el nombre.
				await expect(
					page.locator("thead th", { hasText: "2024" }),
				).toBeHidden();
				await expect(fila(page, BOCA).locator(".avg-years")).toContainText(
					"2024 45/27",
				);
			} else {
				await expect(
					page.locator("thead th", { hasText: "2024" }),
				).toBeVisible();
				await expect(fila(page, BOCA).locator(".avg-years")).toBeHidden();
			}
		});
	}

	test("a 360px con favorito (estrella y tema) la tabla sigue sin scroll horizontal", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 360, height: 900 });
		await page.addInitScript((s) => {
			try {
				localStorage.setItem("futbolytics:favorite-team", s);
			} catch {}
		}, INDEPENDIENTE);
		await page.goto(rutaComp("es", "promedios"));
		await expect(fila(page, INDEPENDIENTE)).toHaveClass(/is-favorite/);
		await page.evaluate(() => document.fonts.ready);
		const sobra = await page.evaluate(() => {
			const sc = document.querySelector(".tbl-scroll") as HTMLElement;
			return sc.scrollWidth - sc.clientWidth;
		});
		expect(sobra).toBeLessThanOrEqual(1);
	});

	test("teclado: Tab llega a los equipos sin trampas", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(rutaComp("es", "promedios"));
		const vistos = new Set<string>();
		for (let i = 0; i < 60 && vistos.size < 6; i++) {
			await page.keyboard.press("Tab");
			const href = await page.evaluate(
				() => (document.activeElement as HTMLAnchorElement)?.pathname ?? "",
			);
			if (/\/equipos\//.test(href)) vistos.add(href);
		}
		expect(vistos.size).toBe(6);
		await expect(page.locator(":focus")).toBeVisible();
	});

	test("en movil la leyenda abre un dialogo y se cierra con Escape", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 900 });
		await page.goto(rutaComp("es", "promedios"));
		await page.getByRole("button", { name: "Cómo leer los promedios" }).click();
		const dialogo = page.getByRole("dialog");
		await expect(dialogo).toContainText("Descenso por promedio");
		await expect(dialogo).toContainText(
			"Empate en promedio: los equipos comparten posición.",
		);
		await expect(dialogo).not.toContainText(/cancha neutral/i);
		await page.keyboard.press("Escape");
		await expect(dialogo).toHaveCount(0);
	});
});
