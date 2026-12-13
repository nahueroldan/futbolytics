import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { rutaComp } from "./datos";

/**
 * Banners del inicio (campeon o lider anual y lideres de zona) en movil: grilla
 * de 2 columnas sin scroll horizontal, cartas con frente minimo y dorso con los
 * datos. En escritorio no hay dorso ni boton de girar.
 */
test.describe("inicio: banners en movil (390px)", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

	test.beforeEach(async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es");
		await expect(page.locator("ul.bnr")).toBeVisible();
	});

	test("sin scroll horizontal: el principal ocupa 2 columnas y los lideres van lado a lado", async ({
		page,
	}) => {
		const lista = page.locator("ul.bnr");
		const sobra = await lista.evaluate((el) => el.scrollWidth - el.clientWidth);
		expect(sobra).toBeLessThanOrEqual(0);
		const pagina = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(pagina).toBeLessThanOrEqual(0);

		// El <li class="bnr-fav"> (carta del favorito) esta vacio y oculto sin favorito.
		const cartas = page.locator("ul.bnr > li:visible");
		expect(await cartas.count()).toBeGreaterThanOrEqual(3);
		const [hero, a, b] = await Promise.all(
			[0, 1, 2].map((i) => cartas.nth(i).boundingBox()),
		);
		if (!hero || !a || !b) throw new Error("faltan banners");
		const ancho = (await lista.boundingBox())?.width ?? 0;
		// Principal: todo el ancho y mas bajo que antes (~15rem); lideres: mitad de ancho, mismo alto y misma fila.
		expect(hero.width).toBeGreaterThan(ancho - 2);
		expect(hero.height).toBeLessThanOrEqual(16 * 16);
		expect(a.width).toBeLessThan(ancho / 2 + 1);
		expect(Math.abs(a.y - b.y)).toBeLessThan(1);
		expect(Math.abs(a.height - b.height)).toBeLessThan(1);
		expect(a.height).toBeLessThanOrEqual(12.5 * 16);
		expect(b.x).toBeGreaterThan(a.x + a.width - 1);
	});

	test("el frente no muestra puntos ni partidos; el dorso si, al tocar la carta", async ({
		page,
	}) => {
		const carta = page.locator(".bn-flip").nth(1);
		await expect(carta).toHaveAttribute("data-flipped", "false");
		await expect(carta.locator(".bn-front .bn-name")).toBeVisible();
		await expect(carta.locator(".bn-front .bn-num")).toBeHidden();
		await expect(carta.locator(".bn-front .bn-detail")).toBeHidden();
		await expect(carta.locator(".bn-back")).toHaveAttribute(
			"aria-hidden",
			"true",
		);

		// Tocar el escudo (el enlace del frente no captura el toque) gira la carta.
		await carta.locator(".bn-front").click({ position: { x: 70, y: 90 } });
		await expect(carta).toHaveAttribute("data-flipped", "true");
		await expect(carta.locator(".bn-front")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
		await expect(carta.locator(".bn-back .bn-num")).toBeVisible();
		await expect(carta.locator(".bn-back .bn-unit")).toHaveText(/puntos?/i);
		await expect(carta.locator(".bn-back .bn-detail")).toContainText(
			/en \d+ partidos/,
		);
		const enlace = carta.getByRole("link", { name: /^Ver equipo/ });
		await expect(enlace).toBeVisible();
		expect((await enlace.boundingBox())?.height).toBeGreaterThanOrEqual(44);

		// Tocar el dorso (fuera del enlace y del boton) vuelve al frente.
		await carta.locator(".bn-back").click({ position: { x: 100, y: 100 } });
		await expect(carta).toHaveAttribute("data-flipped", "false");
	});

	test("el dorso repite el de las cartas de equipos: mosaico arriba y placa abajo, sin texto sobre el mosaico", async ({
		page,
	}) => {
		for (const i of [0, 1]) {
			const carta = page.locator(".bn-flip").nth(i);
			await carta.getByRole("button", { name: /^Ver datos de / }).click();
			const dorso = carta.locator(".bn-back");
			const mosaico = dorso.locator("svg.crest-mosaic");
			await expect(mosaico).toBeVisible();
			expect(await mosaico.locator("pattern image").count()).toBe(1);
			const [m, placa, cara] = await Promise.all([
				mosaico.boundingBox(),
				dorso.locator(".bn-plate").boundingBox(),
				dorso.boundingBox(),
			]);
			if (!m || !placa || !cara) throw new Error("faltan cajas del dorso");
			// El mosaico queda arriba de la placa (no se superpone con texto) y la placa ocupa 40% o mas.
			expect(m.y + m.height).toBeLessThanOrEqual(placa.y + 1);
			expect(placa.height).toBeGreaterThan(cara.height * 0.35);
			// Todo el texto del dorso va dentro de la placa o de su pestana, nunca sobre el mosaico.
			for (const sel of [
				".bn-back-title",
				".bn-num",
				".bn-unit",
				".bn-detail",
			]) {
				const t = await dorso.locator(sel).first().boundingBox();
				expect(t?.y ?? 0).toBeGreaterThanOrEqual(m.y + m.height - 1);
			}
			await carta.getByRole("button", { name: "Volver" }).click();
		}
	});

	test("girada, la carta muestra el mosaico y NO el escudo grande del frente (tambien con animaciones)", async ({
		page,
	}) => {
		// Con animaciones: el escudo del campeon flota (animation + filter), el caso que Safari
		// dibujaba del lado equivocado aunque la cara tuviera `backface-visibility: hidden`.
		await page.emulateMedia({ reducedMotion: "no-preference" });
		await page.reload();
		await expect(page.locator("ul.bnr")).toBeVisible();
		const cartas = page.locator(".bn-flip");
		const total = await cartas.count();
		expect(total).toBeGreaterThanOrEqual(3);
		for (let i = 0; i < total; i++) {
			const carta = cartas.nth(i);
			await carta.getByRole("button", { name: /^Ver datos de / }).click();
			await expect(carta).toHaveAttribute("data-flipped", "true");
			const frente = carta.locator(".bn-front");
			const escudo = frente.locator(".bn-crest");
			// Tras el giro (0,45 s) el frente deja de pintarse: visibility, no solo backface.
			await expect
				.poll(() => frente.evaluate((el) => getComputedStyle(el).visibility))
				.toBe("hidden");
			await expect(escudo).toBeHidden();
			await expect(carta.locator(".bn-back svg.crest-mosaic")).toBeVisible();
			// Lo que hay en el centro de la carta es el dorso, nunca el escudo del frente.
			const arriba = await carta.evaluate((el) => {
				const r = el.getBoundingClientRect();
				const hit = document.elementFromPoint(
					r.left + r.width / 2,
					r.top + r.height * 0.3,
				);
				return {
					enFrente: !!hit?.closest(".bn-front"),
					esEscudo: !!hit?.closest(".bn-crest-link"),
				};
			});
			expect(arriba.enFrente).toBe(false);
			expect(arriba.esEscudo).toBe(false);
			// Y al volver, el frente reaparece y el dorso se oculta.
			await carta.getByRole("button", { name: "Volver" }).click();
			await expect(escudo).toBeVisible();
			await expect
				.poll(() =>
					carta
						.locator(".bn-back")
						.evaluate((el) => getComputedStyle(el).visibility),
				)
				.toBe("hidden");
		}
	});

	test("con teclado: boton de girar, foco al dorso, Escape vuelve", async ({
		page,
	}) => {
		const carta = page.locator(".bn-flip").first();
		const abrir = carta.getByRole("button", { name: /^Ver datos de / });
		await expect(abrir).toHaveAttribute("aria-pressed", "false");
		const caja = await abrir.boundingBox();
		expect(caja?.width).toBeGreaterThanOrEqual(44);
		expect(caja?.height).toBeGreaterThanOrEqual(44);

		await abrir.focus();
		await page.keyboard.press("Enter");
		await expect(carta).toHaveAttribute("data-flipped", "true");
		await expect(carta.locator(".bn-back .bn-num")).toBeVisible();
		const volver = carta.getByRole("button", { name: "Volver" });
		await expect(volver).toBeFocused();
		await expect(volver).toHaveAttribute("aria-pressed", "true");

		await page.keyboard.press("Escape");
		await expect(carta).toHaveAttribute("data-flipped", "false");
		await expect(abrir).toBeFocused();

		// Espacio tambien gira, y "Volver" lo deshace.
		await page.keyboard.press("Space");
		await expect(carta).toHaveAttribute("data-flipped", "true");
		await volver.click();
		await expect(carta).toHaveAttribute("data-flipped", "false");
	});
});

for (const tema of ["light", "dark"] as const) {
	for (const ancho of [390, 360]) {
		test(`axe: banners girados (dorso) en tema ${tema} a ${ancho}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: ancho, height: 844 });
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
				} catch {}
			}, tema);
			await page.goto("/es");
			await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
			const abrir = page.getByRole("button", { name: /^Ver datos de / });
			const total = await abrir.count();
			expect(total).toBeGreaterThanOrEqual(3);
			// Al girar, el frente queda aria-hidden y deja de contar: siempre el primero.
			for (let i = 0; i < total; i++) await abrir.first().click();
			await expect(page.locator('.bn-flip[data-flipped="true"]')).toHaveCount(
				total,
			);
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

test("los escudos de banners, versus, cartas y tablas llevan sombra (drop-shadow)", async ({
	page,
}) => {
	for (const [ruta, sel] of [
		["/es", ".bn-crest"],
		["/es", ".mcard-crest"],
		["/es/equipos", ".tc-crest"],
		[rutaComp("es", "tablas"), "img.crest-shadow-sm"],
	] as const) {
		await page.goto(ruta);
		const filtro = await page
			.locator(sel)
			.first()
			.evaluate((el) => getComputedStyle(el).filter);
		expect(filtro, `${ruta} ${sel}`).toContain("drop-shadow");
	}
});

test.describe("inicio: banners en escritorio (1280px)", () => {
	test.use({ viewport: { width: 1280, height: 900 } });

	test("no hay dorso ni boton de girar y los datos siguen en la placa", async ({
		page,
	}) => {
		await page.goto("/es");
		const carta = page.locator(".bn-flip").nth(1);
		await expect(carta.locator(".bn-back")).toBeHidden();
		await expect(carta.locator(".bn-flip-btn")).toHaveCount(2);
		await expect(carta.locator(".bn-flip-btn").first()).toBeHidden();
		await expect(carta.locator(".bn-front .bn-num")).toBeVisible();
		await expect(carta.locator(".bn-front .bn-detail")).toBeVisible();
		await expect(carta.getByRole("heading", { level: 3 })).toBeVisible();
	});
});
