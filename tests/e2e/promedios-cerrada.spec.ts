import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { EQUIPOS, rutaComp } from "./datos";

/**
 * /promedios con la TEMPORADA CERRADA (estado `campeones` de la base E2E: ambas fases de
 * zonas y ambos playoffs terminados; este spec corre en el proyecto "campeones", con su
 * propia base y su propio servidor, igual que inicio-campeones.spec.ts) y el reglamento
 * 2026 VERIFICADO (con fuentes secundarias).
 *
 * Datos (PROMEDIOS_TOTALES_CERRADA): EQUIPOS[5] (san-lorenzo) es ULTIMO EN AMBAS TABLAS:
 * baja por promedio (22/63 = 0,349) y el segundo cupo pasa al siguiente de la tabla ANUAL,
 * EQUIPOS[1] (estudiantes). Es el caso Estudiantes de Rio Cuarto / Aldosivi de 2026.
 * boca 112/63 = 1,7777 (truncado 1,777; redondeado seria 1,778).
 */
const [BOCA, ESTUDIANTES, INDEPENDIENTE, LANUS, NEWELLS, SAN_LORENZO] =
	EQUIPOS.map((e) => e.slug);

const fila = (page: Page, slug: string) =>
	page.locator(`tbody tr:has(a[href$="/equipos/${slug}"])`);

test.describe("promedios con la temporada cerrada", () => {
	test("el ultimo en ambas tablas baja por promedio y el segundo cupo es del siguiente de la anual", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		const promedio = fila(page, SAN_LORENZO);
		const anual = fila(page, ESTUDIANTES);
		await expect(promedio).toHaveClass(/tone-relegation/);
		await expect(anual).toHaveClass(/tone-relegation/);
		await expect(promedio.locator(".avg-status")).toHaveText(
			"Descendido por promedio",
		);
		await expect(anual.locator(".avg-status")).toHaveText(
			"Descendido por tabla anual",
		);
		// Texto para lectores (no solo color): el sr-only de la primera celda y la flecha.
		await expect(promedio.locator("td .sr-only").first()).toContainText(
			"Descendido por promedio",
		);
		await expect(anual.locator("td .sr-only").first()).toContainText(
			"Descendido por tabla anual",
		);
		await expect(promedio.locator("svg")).toBeVisible();
		await expect(anual.locator("svg")).toBeVisible();
		// Los demas no se marcan.
		for (const s of [BOCA, INDEPENDIENTE, LANUS, NEWELLS]) {
			await expect(fila(page, s)).not.toHaveClass(/tone-relegation/);
			await expect(fila(page, s).locator(".avg-status")).toHaveCount(0);
		}
		await expect(page.locator("tbody .avg-status")).toHaveCount(2);
		// La linea de corte dice lo decidido, no "ultimos N".
		await expect(page.locator("tr.cutline .cutline-label")).toHaveText(
			"Descendido por promedio",
		);
		await expect(page.locator("main")).not.toContainText(/zona de descenso/i);
		await expect(page.locator("main")).not.toContainText(/últimos? \d/);
	});

	test("promedios truncados a 3 decimales (no redondeados)", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		// 112/63 = 1,7777...: truncado 1,777 (redondeado seria 1,778).
		await expect(fila(page, BOCA)).toContainText("1,777");
		await expect(fila(page, BOCA)).not.toContainText("1,778");
		// 22/63 = 0,3492...
		await expect(fila(page, SAN_LORENZO)).toContainText("0,349");
		await page.goto(rutaComp("en", "promedios"));
		await expect(fila(page, BOCA)).toContainText("1.777");
	});

	test("reglas verificadas: sin aviso de verificacion; nota con la fuente y el desempate", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "promedios"));
		const nota = page.getByRole("note");
		await expect(nota).toContainText(
			"Reglamento: 1 descenso por promedio y 1 por tabla anual.",
		);
		await expect(nota).not.toContainText("Reglas en verificación");
		await expect(nota).toContainText("fuentes periodísticas");
		await expect(nota).toContainText(
			"El desempate por promedio sigue la regla citada",
		);
		await expect(nota).toContainText("art. 26.2");
		await expect(nota.getByRole("link", { name: "Fuente" })).toHaveAttribute(
			"href",
			/^https:\/\/espndeportes\.espn\.com\//,
		);
		// No se afirma lo que no tiene articulo citado.
		await expect(page.locator("main")).not.toContainText(
			/cancha neutral|72 horas|alargue|diferencia de gol/i,
		);
	});

	test("en ingles: textos del estado cerrado", async ({ page }) => {
		await page.goto(rutaComp("en", "promedios"));
		await expect(fila(page, SAN_LORENZO).locator(".avg-status")).toHaveText(
			"Relegated by average",
		);
		await expect(fila(page, ESTUDIANTES).locator(".avg-status")).toHaveText(
			"Relegated by annual table",
		);
		await expect(page.locator("tr.cutline .cutline-label")).toHaveText(
			"Relegated by average",
		);
		const nota = page.getByRole("note");
		await expect(nota).not.toContainText("Rules under verification");
		await expect(nota).toContainText("Rules confirmed with press sources");
	});

	test("la leyenda explica el descenso por promedio y por tabla anual", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 900 });
		await page.goto(rutaComp("es", "promedios"));
		await page.getByRole("button", { name: "Cómo leer los promedios" }).click();
		const dialogo = page.getByRole("dialog");
		await expect(dialogo).toContainText("Descendido por promedio");
		await expect(dialogo).toContainText("Descendido por tabla anual");
		await expect(dialogo).toContainText("pasa al siguiente con menos puntos");
		await page.keyboard.press("Escape");
		await expect(dialogo).toHaveCount(0);
	});

	for (const ancho of [360, 390, 1440]) {
		test(`a ${ancho}px: sin overflow, sin texto menor a 12px y con las dos marcas visibles`, async ({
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
			expect(m.scroll).toBeLessThanOrEqual(1);
			expect(m.chicos).toEqual([]);
			await expect(
				fila(page, SAN_LORENZO).locator(".avg-status"),
			).toBeVisible();
			await expect(
				fila(page, ESTUDIANTES).locator(".avg-status"),
			).toBeVisible();
		});
	}

	for (const tema of ["light", "dark"] as const) {
		test(`axe sin violaciones (tema ${tema}, movil y escritorio)`, async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
				} catch {}
			}, tema);
			for (const ancho of [390, 1280]) {
				await page.setViewportSize({ width: ancho, height: 900 });
				await page.goto(rutaComp("es", "promedios"));
				await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
				await expect(page.locator(".avg-status").first()).toBeVisible();
				const r = await new AxeBuilder({ page }).analyze();
				expect(
					r.violations.map((v) => `${v.id}: ${v.nodes.length} nodos`),
				).toEqual([]);
			}
		});
	}

	test("el equipo favorito descendido conserva el tema, la fila resaltada y el texto del descenso", async ({
		page,
	}) => {
		await page.addInitScript((s) => {
			try {
				localStorage.setItem("futbolytics:favorite-team", s);
				localStorage.setItem("futbolytics:theme", "light");
			} catch {}
		}, SAN_LORENZO);
		await page.goto(rutaComp("es", "promedios"));
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			SAN_LORENZO,
		);
		const fav = fila(page, SAN_LORENZO);
		await expect(fav).toHaveClass(/is-favorite/);
		await expect(fav).toHaveClass(/tone-relegation/);
		await expect(fav.locator(".avg-status")).toBeVisible();
	});
});
