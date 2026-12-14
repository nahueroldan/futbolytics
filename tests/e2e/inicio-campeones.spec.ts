import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { CAMPEONES } from "./datos-campeones";

/**
 * Inicio con la temporada terminada: tres banners de campeon IGUALES (Apertura,
 * Clausura y Liga, en ese orden), sin cifras ni resultados y sin ninguno mas
 * grande o destacado que los otros. Este spec corre en su propio proyecto de
 * Playwright ("campeones"): otra base (seed con E2E_ESTADO=campeones, ver
 * tests/e2e/datos-campeones.ts), otro build y otro servidor, porque el inicio es
 * ISR y el estado "en curso" de las demas specs no tiene campeones.
 *
 * Estado: campeon Apertura = EQUIPOS[4], campeon Clausura = EQUIPOS[0] y campeon
 * de Liga = EQUIPOS[0]. EQUIPOS[5] no figura en ningun banner. Con campeon de
 * liga no hay lideres de zona.
 */
const ORDEN = ["torneo-apertura", "torneo-clausura", "liga"];
const PISO = 12;

async function favorito(page: Page, slug: string) {
	await page.addInitScript((s) => {
		try {
			localStorage.setItem("futbolytics:favorite-team", s);
		} catch {}
	}, slug);
}

/** Banners visibles de la lista, en orden de DOM, con su caja. */
async function banners(page: Page) {
	return page.locator("ul.bnr > li[data-banner]:visible").evaluateAll((els) =>
		els.map((el) => {
			const r = el.getBoundingClientRect();
			return {
				key: el.getAttribute("data-banner"),
				team: el.getAttribute("data-team"),
				x: r.x,
				y: r.y,
				width: r.width,
				height: r.height,
			};
		}),
	);
}

/** Textos visibles con font-size < PISO (sin sr-only ni caras ocultas). */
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
			if (Number.parseFloat(cs.fontSize) < piso)
				out.push(`${cs.fontSize} ${el.className} "${text.slice(0, 30)}"`);
		}
		return out;
	}, PISO);
}

async function sinScrollHorizontal(page: Page) {
	const sobra = await page.evaluate(() => ({
		pagina:
			document.documentElement.scrollWidth -
			document.documentElement.clientWidth,
		lista: (() => {
			const l = document.querySelector("ul.bnr") as HTMLElement;
			return l.scrollWidth - l.clientWidth;
		})(),
	}));
	expect(sobra.pagina).toBeLessThanOrEqual(0);
	expect(sobra.lista).toBeLessThanOrEqual(0);
}

/** Todos los banners miden lo mismo (ancho y alto, a 1 px). */
function iguales(b: Awaited<ReturnType<typeof banners>>) {
	for (const x of b) {
		expect(Math.abs(x.width - b[0].width)).toBeLessThan(1);
		expect(Math.abs(x.height - b[0].height)).toBeLessThan(1);
	}
}

/** Sin cifras de resultado en los banners: ningun digito fuera del ano de la temporada. */
async function sinCifras(page: Page) {
	const banner = page.locator("ul.bnr > li[data-banner]");
	await expect(banner.locator(".bn-num, .bn-unit, .bn-detail")).toHaveCount(0);
	for (const t of await banner.allTextContents())
		expect(t.replaceAll("2026", "")).not.toMatch(/\d/);
}

test.describe("inicio con campeones de torneo (1440px)", () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test.beforeEach(async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
	});

	test("orden: Apertura, Clausura y Liga, tres cartas iguales en una fila; sin lideres de zona", async ({
		page,
	}) => {
		await page.goto("/es");
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(ORDEN);
		expect(b.map((x) => x.team)).toEqual([
			CAMPEONES.apertura.campeon.slug,
			CAMPEONES.clausura.campeon.slug,
			CAMPEONES.liga.slug,
		]);
		// De izquierda a derecha, en una sola fila y del mismo ancho y alto (ninguno destaca).
		expect(b[1].x).toBeGreaterThan(b[0].x);
		expect(b[2].x).toBeGreaterThan(b[1].x);
		expect(Math.abs(b[0].y - b[1].y)).toBeLessThan(1);
		expect(Math.abs(b[1].y - b[2].y)).toBeLessThan(1);
		iguales(b);
		// Los tres son la misma variante de banner: ninguno es el "hero" grande.
		await expect(page.locator("ul.bnr .bn-hero")).toHaveCount(0);
		await expect(page.locator("ul.bnr .bn-champ")).toHaveCount(3);
		await expect(page.locator("[data-banner^='zone-']")).toHaveCount(0);
		await sinScrollHorizontal(page);
		expect(await textosChicos(page)).toEqual([]);
	});

	test("textos: solo etiqueta, escudo y club; sin marcador, penales, rival, puntos ni cifras", async ({
		page,
	}) => {
		await page.goto("/es");
		for (const name of [
			"Campeón Apertura 2026",
			"Campeón Clausura 2026",
			"Campeón de Liga 2026",
		])
			await expect(page.getByRole("heading", { level: 3, name })).toBeVisible();
		await sinCifras(page);
		const todo = page.locator("ul.bnr");
		await expect(todo).not.toContainText(
			/puntos?|pen\.|contra |sobre |partidos/i,
		);
		// El escudo enlaza a la ficha del campeon.
		const apertura = page.locator("li[data-banner='torneo-apertura']");
		await expect(
			apertura.getByRole("link", { name: CAMPEONES.apertura.campeon.name }),
		).toHaveAttribute("href", `/es/equipos/${CAMPEONES.apertura.campeon.slug}`);
	});

	test("en ingles", async ({ page }) => {
		await page.goto("/en");
		await expect(
			page.getByRole("heading", { level: 3, name: "Apertura 2026 Champion" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { level: 3, name: "Clausura 2026 Champion" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { level: 3, name: "League Champion 2026" }),
		).toBeVisible();
		await sinCifras(page);
		await expect(page.locator("ul.bnr")).not.toContainText(/ vs |pens/i);
	});

	test("favorito campeon de Apertura: ese banner se oculta y quedan Clausura y Liga", async ({
		page,
	}) => {
		await favorito(page, CAMPEONES.apertura.campeon.slug);
		await page.goto("/es");
		await expect(page.locator("li.bnr-fav .bn-hero")).toBeVisible();
		await expect(
			page.locator("li[data-banner='torneo-apertura']"),
		).toBeHidden();
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(["torneo-clausura", "liga"]);
		// Quedan dos apilados junto a la carta, del mismo ancho y alto.
		iguales(b);
		await expect(page.locator("ul.bnr")).toHaveCSS("--bnr-rest", "2");
		await sinScrollHorizontal(page);
	});

	test("favorito campeon de Clausura y de Liga: se ocultan los dos y queda solo Apertura", async ({
		page,
	}) => {
		await favorito(page, CAMPEONES.liga.slug);
		await page.goto("/es");
		await expect(page.locator("li.bnr-fav .bn-hero")).toBeVisible();
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(["torneo-apertura"]);
		await expect(page.locator("ul.bnr")).toHaveCSS("--bnr-rest", "1");
		// El banner que queda llena la columna derecha junto a la carta del favorito.
		const fav = await page.locator("li.bnr-fav").boundingBox();
		expect(b[0].x).toBeGreaterThan((fav?.x ?? 0) + (fav?.width ?? 0) - 1);
		expect(b[0].height).toBeGreaterThan(200);
		await sinScrollHorizontal(page);
		expect(await textosChicos(page)).toEqual([]);
	});

	test("favorito sin banner: quedan los tres junto a la carta", async ({
		page,
	}) => {
		await favorito(page, CAMPEONES.ninguno.slug);
		await page.goto("/es");
		await expect(page.locator("li.bnr-fav .bn-hero")).toBeVisible();
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(ORDEN);
		iguales(b);
		await expect(page.locator("ul.bnr")).toHaveCSS("--bnr-rest", "3");
		await sinScrollHorizontal(page);
	});

	test("accesibilidad (axe)", async ({ page }) => {
		await page.goto("/es");
		await expect(page.locator("ul.bnr")).toBeVisible();
		const r = await new AxeBuilder({ page }).analyze();
		expect(r.violations).toEqual([]);
	});
});

test.describe("inicio con campeones de torneo (390px)", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

	test.beforeEach(async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
	});

	test("tres cartas iguales: Apertura y Clausura lado a lado y la Liga centrada abajo, mismo ancho y alto", async ({
		page,
	}) => {
		await page.goto("/es");
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(ORDEN);
		const lista = await page.locator("ul.bnr").boundingBox();
		const ancho = lista?.width ?? 0;
		expect(Math.abs(b[0].y - b[1].y)).toBeLessThan(1);
		expect(b[1].x).toBeGreaterThan(b[0].x + b[0].width - 1);
		expect(b[0].width).toBeLessThan(ancho / 2 + 1);
		expect(b[2].y).toBeGreaterThan(b[0].y + b[0].height - 1);
		// La tercera no se estira ni se destaca: mismo ancho y alto, centrada.
		iguales(b);
		expect(
			Math.abs(b[2].x + b[2].width / 2 - (lista?.x ?? 0) - ancho / 2),
		).toBeLessThan(2);
		await sinScrollHorizontal(page);
	});

	test("ningun texto baja de 12px, el frente solo lleva etiqueta corta y no hay cifras", async ({
		page,
	}) => {
		await page.goto("/es");
		await page.evaluate(() => document.fonts.ready);
		expect(await textosChicos(page)).toEqual([]);
		const carta = page.locator("li[data-banner='torneo-apertura'] .bn-flip");
		await expect(carta.locator(".bn-front .bn-t-short")).toHaveText(
			"Campeón Apertura",
		);
		await sinCifras(page);
	});

	test("la carta gira: el dorso trae la etiqueta y el enlace de 44px, sin cifras", async ({
		page,
	}) => {
		await page.goto("/es");
		const carta = page.locator("li[data-banner='torneo-apertura'] .bn-flip");
		await carta.locator(".bn-front").click({ position: { x: 70, y: 90 } });
		await expect(carta).toHaveAttribute("data-flipped", "true");
		await expect(carta.locator(".bn-back .bn-back-title")).toHaveText(
			"Campeón Apertura",
		);
		await expect(carta.locator(".bn-back")).not.toContainText(/\d/);
		const enlace = carta.getByRole("link", { name: /^Ver equipo/ });
		expect((await enlace.boundingBox())?.height).toBeGreaterThanOrEqual(44);
		const boton = carta.locator(".bn-back .bn-flip-btn");
		const caja = await boton.boundingBox();
		expect(caja?.width).toBeGreaterThanOrEqual(44);
		expect(caja?.height).toBeGreaterThanOrEqual(44);
		// Nada se sale de la carta (el dorso no desborda su placa).
		const desborda = await carta
			.locator(".bn-back")
			.evaluate((el) => el.scrollHeight - el.clientHeight);
		expect(desborda).toBeLessThanOrEqual(1);
		expect(await textosChicos(page)).toEqual([]);
	});

	test("favorito campeon de Apertura: la carta arriba y Clausura y Liga lado a lado, iguales", async ({
		page,
	}) => {
		await favorito(page, CAMPEONES.apertura.campeon.slug);
		await page.goto("/es");
		await expect(page.locator("li.bnr-fav .bn-hero")).toBeVisible();
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(["torneo-clausura", "liga"]);
		expect(Math.abs(b[0].y - b[1].y)).toBeLessThan(1);
		iguales(b);
		await sinScrollHorizontal(page);
		expect(await textosChicos(page)).toEqual([]);
	});

	test("favorito campeon de Clausura y de Liga: queda Apertura sola, del mismo tamano y centrada", async ({
		page,
	}) => {
		await favorito(page, CAMPEONES.liga.slug);
		await page.goto("/es");
		await expect(page.locator("li.bnr-fav .bn-hero")).toBeVisible();
		const b = await banners(page);
		expect(b.map((x) => x.key)).toEqual(["torneo-apertura"]);
		const lista = await page.locator("ul.bnr").boundingBox();
		const ancho = lista?.width ?? 0;
		// Mismo ancho que una columna de las otras (no se estira a las dos).
		expect(Math.abs(b[0].width - (ancho - 12) / 2)).toBeLessThan(1);
		expect(
			Math.abs(b[0].x + b[0].width / 2 - (lista?.x ?? 0) - ancho / 2),
		).toBeLessThan(2);
		await sinScrollHorizontal(page);
	});

	test("accesibilidad (axe)", async ({ page }) => {
		await page.goto("/es");
		await expect(page.locator("ul.bnr")).toBeVisible();
		const r = await new AxeBuilder({ page }).analyze();
		expect(r.violations).toEqual([]);
	});
});
