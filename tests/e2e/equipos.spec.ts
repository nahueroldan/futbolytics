import { expect, test } from "@playwright/test";
import { EQUIPOS_LISTADOS } from "./datos";

test.describe("equipos: cartas con carrusel", () => {
	test("la carta se da vuelta con el boton, con Enter y vuelve al frente", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es/equipos");
		const carta = page.locator(".tc").first();
		await expect(carta).toHaveAttribute("data-flipped", "false");

		const frente = carta.getByRole("button", {
			name: /^Dar vuelta la carta de /,
		});
		await expect(frente).toHaveAttribute("aria-pressed", "false");
		await frente.click();
		await expect(carta).toHaveAttribute("data-flipped", "true");
		// El frente deja de estar disponible (aria-hidden + inert); el dorso lo reemplaza.
		await expect(carta.locator(".tc-front")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
		await expect(carta.locator(".tc-back")).toHaveAttribute(
			"aria-hidden",
			"false",
		);

		const dorso = carta.getByRole("button", {
			name: /^Dar vuelta la carta de /,
		});
		await expect(dorso).toHaveAttribute("aria-pressed", "true");
		await dorso.focus();
		await page.keyboard.press("Enter");
		await expect(carta).toHaveAttribute("data-flipped", "false");
	});

	test("Ver ficha lleva a la ficha del equipo (la carta no es un enlace)", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		const carta = page.locator(".tc").first();
		await expect(carta.locator("a:has(.tc-art)")).toHaveCount(0);
		await carta.getByRole("link", { name: /^Ver ficha de / }).click();
		await expect(page).toHaveURL(/\/es\/equipos\/[a-z0-9-]+$/);
	});

	test("las flechas del teclado y los botones mueven el carrusel", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		const anterior = page.getByRole("button", { name: "Carta anterior" });
		const siguiente = page.getByRole("button", { name: "Carta siguiente" });
		await expect(anterior).toHaveAttribute("aria-disabled", "true");

		await page.locator(".tc-flip").first().focus();
		await page.keyboard.press("ArrowRight");
		await page.keyboard.press("ArrowRight");
		await expect(anterior).not.toHaveAttribute("aria-disabled", "true");
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await expect(anterior).toHaveAttribute("aria-disabled", "true");
		// Los botones de flecha tambien avanzan.
		await siguiente.click();
		await expect(anterior).not.toHaveAttribute("aria-disabled", "true");
	});

	test("hay una carta por equipo con sus estadisticas y el orden alfabetico", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		await expect(page.locator(".tcar > li")).toHaveCount(
			EQUIPOS_LISTADOS.length,
		);
		const nombres = await page.locator(".tc-front .tc-name").allTextContents();
		expect(nombres).toEqual(
			[...nombres].sort((a, b) => a.localeCompare(b, "es")),
		);
		await expect(
			page.locator(".tc-front .tc-stats").first().locator("dt"),
		).toHaveText(["PJ", "G", "E", "P", "GF", "GC"]);
	});

	test.describe("escritorio: carrusel a ancho de ventana", () => {
		test("1440: cartas mas grandes que en movil, carrusel sangrado y sin scroll horizontal", async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto("/es/equipos");
			const carta = await page.locator(".tcar-item").first().boundingBox();
			expect(carta?.width ?? 0).toBeGreaterThanOrEqual(19 * 16);
			expect(carta?.width ?? 0).toBeLessThanOrEqual(28 * 16);
			const carrusel = await page.locator(".tcar-section").boundingBox();
			expect(Math.round(carrusel?.x ?? 99)).toBe(0);
			expect(Math.round(carrusel?.width ?? 0)).toBe(1440);
			const over = await page.evaluate(
				() =>
					document.documentElement.scrollWidth >
					document.documentElement.clientWidth,
			);
			expect(over).toBe(false);
		});

		test("1440: las laterales giran menos que en movil (<= 35 grados)", async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto("/es/equipos");
			// La segunda carta es la vecina de la primera (centrada): rotateY +/- 35 como maximo.
			await expect
				.poll(() =>
					page
						.locator(".tcar-item > .tc")
						.nth(1)
						.evaluate((el) => el.style.transform),
				)
				.toContain("rotateY(-35deg)");
		});

		test("1440: la primera carta arranca en el margen del contenido y la ultima termina en el otro margen (sin hueco)", async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto("/es/equipos");
			const items = page.locator(".tcar-item");
			const anterior = page.getByRole("button", { name: "Carta anterior" });
			const siguiente = page.getByRole("button", { name: "Carta siguiente" });
			// Contenido: max-w-6xl (72rem) centrado + 1rem de padding => x = 144 a 1296 a 1440.
			const izq = (1440 - 72 * 16) / 2 + 16;
			const der = 1440 - izq;
			await expect(anterior).toHaveAttribute("aria-disabled", "true");
			const primera = await items.first().boundingBox();
			// La izquierda de la primera carta no deja ni media carta de hueco.
			expect(Math.abs((primera?.x ?? 0) - izq)).toBeLessThanOrEqual(24);

			await page.locator(".tc-flip").first().focus();
			await page.keyboard.press("End");
			await expect(siguiente).toHaveAttribute("aria-disabled", "true");
			await expect(anterior).not.toHaveAttribute("aria-disabled", "true");
			await expect
				.poll(async () => {
					const b = await items.last().boundingBox();
					return Math.abs((b?.x ?? 0) + (b?.width ?? 0) - der);
				})
				.toBeLessThanOrEqual(24);

			await page.keyboard.press("Home");
			await expect(anterior).toHaveAttribute("aria-disabled", "true");
			await expect
				.poll(async () => {
					const b = await items.first().boundingBox();
					return Math.abs((b?.x ?? 0) - izq);
				})
				.toBeLessThanOrEqual(24);
		});

		test("1440: al avanzar con el boton, la carta activa (de frente) queda dentro de la pantalla", async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto("/es/equipos");
			await page.getByRole("button", { name: "Carta siguiente" }).click();
			await expect(
				page.getByRole("button", { name: "Carta anterior" }),
			).not.toHaveAttribute("aria-disabled", "true");
			const segunda = page.locator(".tcar-item").nth(1);
			await expect
				.poll(() => segunda.locator(".tc").evaluate((el) => el.style.transform))
				.toMatch(/rotateY\(-?[0-4](\.\d+)?deg\)/);
			const b = await segunda.boundingBox();
			expect(b?.x ?? -1).toBeGreaterThanOrEqual(0);
			expect((b?.x ?? 0) + (b?.width ?? 0)).toBeLessThanOrEqual(1440);
		});

		test("movil 390: carta de hasta 19rem y el carrusel no sangra", async ({
			page,
		}) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await page.goto("/es/equipos");
			const carta = await page.locator(".tcar-item").first().boundingBox();
			expect(carta?.width ?? 0).toBeLessThanOrEqual(19 * 16);
			const carrusel = await page.locator(".tcar-section").boundingBox();
			expect(carrusel?.width ?? 0).toBeLessThanOrEqual(390);
			await expect
				.poll(() =>
					page
						.locator(".tcar-item > .tc")
						.nth(1)
						.evaluate((el) => el.style.transform),
				)
				.toContain("rotateY(-70deg)");
		});
	});

	test.describe("solo teclado", () => {
		test("el carrusel y cada carta tienen nombre accesible con posicion", async ({
			page,
		}) => {
			await page.goto("/es/equipos");
			const region = page.getByRole("region", { name: "Cartas de equipos" });
			await expect(region).toHaveAttribute("aria-roledescription", "carrusel");
			const items = page.locator(".tcar > li");
			await expect(items.first()).toHaveAttribute(
				"aria-label",
				new RegExp(`^1 de ${EQUIPOS_LISTADOS.length}: `),
			);
			await expect(items.last()).toHaveAttribute(
				"aria-label",
				new RegExp(
					`^${EQUIPOS_LISTADOS.length} de ${EQUIPOS_LISTADOS.length}: `,
				),
			);
			// Los controles de orden son pulsadores con estado.
			await expect(
				page.getByRole("button", { name: "Orden alfabético" }),
			).toHaveAttribute("aria-pressed", "true");
			await expect(
				page.getByRole("button", { name: "Por zona" }),
			).toHaveAttribute("aria-pressed", "false");
		});

		test("Tab recorre la carta (girar, ver ficha, favorito) sin trampas y sigue a la siguiente", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es/equipos");
			const primera = page.locator(".tcar > li").first();
			await primera.locator(".tc-front .tc-flip").focus();
			await page.keyboard.press("Tab");
			await expect(
				primera.getByRole("link", { name: /^Ver ficha de / }),
			).toBeFocused();
			await page.keyboard.press("Tab");
			await expect(primera.locator(".tc-fav button")).toBeFocused();
			await page.keyboard.press("Tab");
			// La cara oculta (dorso) no se alcanza: el foco pasa a la carta siguiente.
			await expect(
				page.locator(".tcar > li").nth(1).locator(".tc-front .tc-flip"),
			).toBeFocused();
			// Shift+Tab vuelve sin quedar atrapado.
			await page.keyboard.press("Shift+Tab");
			await expect(primera.locator(".tc-fav button")).toBeFocused();
		});

		test("flechas, Home y End cambian de carta y mueven el foco", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es/equipos");
			const items = page.locator(".tcar > li");
			await items.first().locator(".tc-front .tc-flip").focus();
			await page.keyboard.press("ArrowRight");
			await expect(items.nth(1).locator(".tc-front .tc-flip")).toBeFocused();
			await page.keyboard.press("End");
			await expect(items.last().locator(".tc-front .tc-flip")).toBeFocused();
			await page.keyboard.press("ArrowRight");
			await expect(items.last().locator(".tc-front .tc-flip")).toBeFocused();
			await page.keyboard.press("Home");
			await expect(items.first().locator(".tc-front .tc-flip")).toBeFocused();
			await page.keyboard.press("ArrowLeft");
			await expect(items.first().locator(".tc-front .tc-flip")).toBeFocused();
		});

		test("Enter o Espacio dan vuelta la carta enfocada, Escape la devuelve y el foco la sigue", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es/equipos");
			const carta = page.locator(".tc").first();
			await carta.locator(".tc-front .tc-flip").focus();
			await page.keyboard.press("Enter");
			await expect(carta).toHaveAttribute("data-flipped", "true");
			await expect(carta.locator(".tc-back .tc-flip")).toBeFocused();
			await page.keyboard.press("Escape");
			await expect(carta).toHaveAttribute("data-flipped", "false");
			await expect(carta.locator(".tc-front .tc-flip")).toBeFocused();
			await page.keyboard.press("Space");
			await expect(carta).toHaveAttribute("data-flipped", "true");
			await expect(carta.locator(".tc-front")).toHaveAttribute("inert", "");
		});

		test("una region aria-live anuncia la carta actual y su cara", async ({
			page,
		}) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto("/es/equipos");
			const vivo = page.locator(".tcar ~ [aria-live=polite]");
			await expect(vivo).toHaveText("");
			await page.locator(".tc-front .tc-flip").first().focus();
			await page.keyboard.press("ArrowRight");
			await expect(vivo).toHaveText(
				new RegExp(`^Carta 2 de ${EQUIPOS_LISTADOS.length}: .+, de frente$`),
			);
			await page.keyboard.press("Enter");
			await expect(vivo).toHaveText(/, dorso$/);
		});

		test("el foco visible tiene un anillo claro en el boton de girar", async ({
			page,
		}) => {
			await page.goto("/es/equipos");
			await page.keyboard.press("Tab");
			const boton = page.locator(".tcar .tc-front .tc-flip").first();
			await boton.focus();
			const outline = await boton.evaluate((el) => {
				const c = getComputedStyle(el);
				return { w: c.outlineWidth, s: c.outlineStyle };
			});
			expect(outline.s).toBe("solid");
			expect(Number.parseFloat(outline.w)).toBeGreaterThanOrEqual(3);
		});
	});

	for (const vp of [
		{ width: 1440, height: 900 },
		{ width: 390, height: 844 },
	]) {
		test.describe(`primer giro y click en laterales (${vp.width})`, () => {
			test.beforeEach(async ({ page }) => {
				await page.setViewportSize(vp);
				await page.goto("/es/equipos");
				await page.locator(".tc").first().waitFor();
			});

			test("la primera vez que se da vuelta una carta no cambia su ancho ni hay layout shift (2 equipos)", async ({
				page,
			}) => {
				await page.evaluate(() => {
					const w = window as unknown as { __cls: number };
					w.__cls = 0;
					new PerformanceObserver((list) => {
						for (const e of list.getEntries()) {
							const ls = e as PerformanceEntry & {
								value: number;
								hadRecentInput: boolean;
							};
							if (!ls.hadRecentInput) w.__cls += ls.value;
						}
					}).observe({ type: "layout-shift", buffered: false });
				});
				for (const indice of [0, 1]) {
					if (indice > 0) {
						await page.getByRole("button", { name: "Carta siguiente" }).click();
						// Espera a que termine el desplazamiento (scrollLeft estable).
						await page.evaluate(
							() =>
								new Promise<void>((done) => {
									const sc = document.querySelector(".tcar") as HTMLElement;
									let last = -1;
									let quietos = 0;
									const f = () => {
										quietos = sc.scrollLeft === last ? quietos + 1 : 0;
										last = sc.scrollLeft;
										if (quietos >= 20) done();
										else requestAnimationFrame(f);
									};
									requestAnimationFrame(f);
								}),
						);
					}
					const r = await page.evaluate(
						(i) =>
							new Promise<{
								widths: number[];
								lefts: number[];
								flipped: string;
							}>((done) => {
								const sc = document.querySelector(".tcar") as HTMLElement;
								const item = sc.children[i] as HTMLElement;
								const card = item.querySelector(".tc") as HTMLElement;
								const rect = () => card.getBoundingClientRect();
								const widths = [rect().width];
								const lefts = [rect().left];
								const t0 = performance.now();
								(
									card.querySelector(
										".tc-front:not([inert]) .tc-flip",
									) as HTMLElement
								).click();
								const f = () => {
									widths.push(rect().width);
									lefts.push(rect().left);
									if (performance.now() - t0 < 1000) requestAnimationFrame(f);
									else
										done({
											widths,
											lefts,
											flipped: card.dataset.flipped ?? "",
										});
								};
								requestAnimationFrame(f);
							}),
						indice,
					);
					expect(r.flipped).toBe("true");
					expect(
						Math.max(...r.widths) - Math.min(...r.widths),
					).toBeLessThanOrEqual(0.5);
					expect(
						Math.max(...r.lefts) - Math.min(...r.lefts),
					).toBeLessThanOrEqual(0.5);
				}
				const cls = await page.evaluate(
					() => (window as unknown as { __cls: number }).__cls,
				);
				expect(cls).toBe(0);
			});

			test("click en una carta lateral la centra sin darla vuelta; click en la activa la da vuelta", async ({
				page,
			}) => {
				const anterior = page.getByRole("button", { name: "Carta anterior" });
				const vecina = page.locator(".tcar-item").nth(1);
				await expect(anterior).toHaveAttribute("aria-disabled", "true");
				// Punto visible de la vecina (en movil asoma solo por el borde derecho).
				const caja = await vecina.boundingBox();
				const x = Math.min(
					(caja?.width ?? 0) / 2,
					vp.width - (caja?.x ?? 0) - 10,
				);
				await vecina.click({ position: { x: Math.max(x, 5), y: 120 } });
				await expect(anterior).not.toHaveAttribute("aria-disabled", "true");
				await expect(vecina.locator(".tc")).toHaveAttribute(
					"data-flipped",
					"false",
				);
				await expect
					.poll(() =>
						vecina
							.locator(".tc")
							.evaluate((el) => (el as HTMLElement).style.transform),
					)
					.toMatch(/rotateY\(-?0(\.\d+)?deg\)/);
				// Ya activa: un click en el cuerpo la da vuelta.
				await vecina.click({ position: { x: 150, y: 120 } });
				await expect(vecina.locator(".tc")).toHaveAttribute(
					"data-flipped",
					"true",
				);
				// Y la primera (ahora lateral) sigue de frente.
				await expect(page.locator(".tc").first()).toHaveAttribute(
					"data-flipped",
					"false",
				);
			});

			test("teclado: Enter y Espacio en el boton de girar siguen dando vuelta la carta", async ({
				page,
			}) => {
				const carta = page.locator(".tc").first();
				const boton = carta.locator(".tc-front .tc-flip");
				await boton.focus();
				await page.keyboard.press("Enter");
				await expect(carta).toHaveAttribute("data-flipped", "true");
				await page.keyboard.press("Space");
				await expect(carta).toHaveAttribute("data-flipped", "false");
			});
		});
	}
});
