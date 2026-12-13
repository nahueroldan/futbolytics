import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { deriveTeamTheme } from "../../lib/ui/team-theme";

/**
 * Equipo favorito: tema plano con los colores del equipo (CSS variables vía
 * data-team-theme, sin flash) y carta del favorito en el inicio. La base E2E tiene
 * 6 equipos (boca-juniors, estudiantes-de-la-plata, independiente, lanus,
 * newells-old-boys, san-lorenzo); los slugs sin fila en las tablas
 * (aldosivi, central-cordoba-sde) solo prueban el tema, sin carta.
 * En esa base el lider anual (banner principal) e independiente, que tambien
 * lidera la zona A; newells-old-boys lidera la zona B; boca no figura en ningun
 * banner. Con eso se prueba que el favorito no se repite en la columna de "otros".
 */
const PREF = "futbolytics:team-colors";

async function favorito(
	page: Page,
	slug: string | null,
	extra: Record<string, string> = {},
) {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.addInitScript(
		([s, others]) => {
			try {
				if (s) localStorage.setItem("futbolytics:favorite-team", s as string);
				for (const [k, v] of Object.entries(others as Record<string, string>))
					localStorage.setItem(k, v);
			} catch {}
		},
		[slug, extra] as const,
	);
}

const rgb = (hex: string) => {
	const n = Number.parseInt(hex.slice(1), 16);
	return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

test.describe("tema del equipo favorito", () => {
	test("sin favorito: sin atributos y con el tema de siempre", async ({
		page,
	}) => {
		await favorito(page, null, { "futbolytics:theme": "light" });
		await page.goto("/es");
		const html = page.locator("html");
		await expect(html).not.toHaveAttribute("data-team-theme", /.*/);
		await expect(html).not.toHaveAttribute("data-fav", /.*/);
		await expect(page.locator("body")).toHaveCSS(
			"background-color",
			rgb("#e8eee6"),
		);
		await expect(page.locator(".bnr-fav")).toBeHidden();
	});

	test("con favorito el tema se aplica antes del primer paint (sin flash)", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors", { "futbolytics:theme": "light" });
		// Registra el primer momento en que <html> recibe data-team-theme y si <body> ya existia.
		await page.addInitScript(() => {
			const w = window as unknown as { __tema?: { bodyListo: boolean } };
			new MutationObserver(() => {
				if (
					!w.__tema &&
					document.documentElement.hasAttribute("data-team-theme")
				)
					w.__tema = { bodyListo: document.body !== null };
			}).observe(document, { attributes: true, subtree: true });
		});
		await page.goto("/es");
		const tema = await page.evaluate(
			() => (window as unknown as { __tema?: { bodyListo: boolean } }).__tema,
		);
		expect(tema).toBeDefined();
		// El script del <head> corre antes de que exista <body>: nada se pinta sin el tema.
		expect(tema?.bodyListo).toBe(false);
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			"boca-juniors",
		);
		await expect(page.locator("body")).toHaveCSS(
			"background-color",
			rgb(deriveTeamTheme({ colors: ["#07458c", "#f9b919"] }, "light").paper),
		);
	});

	test("tema plano: barra en el color primario, texto por luminancia, sin degradados ni sombras", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, "boca-juniors", { "futbolytics:theme": "light" });
		await page.goto("/es");
		const barra = page.locator("header.brand-bar");
		await expect(barra).toHaveCSS("background-color", rgb("#07458c"));
		await expect(barra).toHaveCSS("background-image", "none");
		await expect(barra.locator("a.brand-link")).toHaveCSS(
			"color",
			rgb("#ffffff"),
		);
		// Franja con el patron de la camiseta (Boca: horizontal) debajo de la barra.
		const franja = await barra.evaluate((el) => {
			const cs = getComputedStyle(el, "::after");
			return { alto: cs.height, fondo: cs.backgroundImage };
		});
		expect(franja.alto).toBe("6px");
		expect(franja.fondo).toContain("linear-gradient");
		// Sin sombra de carta: la sombra elevada queda transparente y de tamano cero (solo el aro del marco).
		const sombra = await page
			.locator(".tbl")
			.first()
			.evaluate((el) => getComputedStyle(el).boxShadow);
		expect(sombra).toMatch(/^rgba\(0, 0, 0, 0\) 0px 0px 0px 0px/);
	});

	test("primario claro (Aldosivi, amarillo): la barra va en amarillo con texto negro", async ({
		page,
	}) => {
		await favorito(page, "aldosivi", { "futbolytics:theme": "light" });
		await page.goto("/es");
		const barra = page.locator("header.brand-bar");
		await expect(barra).toHaveCSS("background-color", rgb("#eec709"));
		await expect(barra.locator("a.brand-link")).toHaveCSS(
			"color",
			rgb("#000000"),
		);
	});

	test("modo oscuro: fondo oscuro neutro y acento del equipo", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors", { "futbolytics:theme": "dark" });
		await page.goto("/es");
		const dark = deriveTeamTheme({ colors: ["#07458c", "#f9b919"] }, "dark");
		await expect(page.locator("body")).toHaveCSS(
			"background-color",
			rgb(dark.paper),
		);
		const accent = await page.evaluate(() =>
			getComputedStyle(document.documentElement).getPropertyValue("--accent"),
		);
		expect(accent.trim()).toBe(dark.accent);
	});

	test("Ajustes: el toggle apaga y enciende los colores y se recuerda", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, "boca-juniors", { "futbolytics:theme": "light" });
		await page.goto("/es");
		const html = page.locator("html");
		await expect(html).toHaveAttribute("data-team-theme", "boca-juniors");

		await page.getByRole("button", { name: "Abrir ajustes" }).click();
		const toggle = page.getByRole("switch", {
			name: "Usar colores de mi equipo",
		});
		await expect(toggle).toHaveAttribute("aria-checked", "true");
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-checked", "false");
		await expect(html).not.toHaveAttribute("data-team-theme", /.*/);
		await expect(page.locator("body")).toHaveCSS(
			"background-color",
			rgb("#e8eee6"),
		);
		// La carta del favorito sigue: el toggle solo cambia los colores.
		await expect(html).toHaveAttribute("data-fav", "1");
		await expect(page.locator(".bnr-fav .bn")).toBeVisible();

		// Se recuerda al recargar (el script del <head> respeta la preferencia).
		await page.reload();
		await expect(page.locator("html")).not.toHaveAttribute(
			"data-team-theme",
			/.*/,
		);
		expect(await page.evaluate((k) => localStorage.getItem(k), PREF)).toBe("0");

		await page.getByRole("button", { name: "Abrir ajustes" }).click();
		await page
			.getByRole("switch", { name: "Usar colores de mi equipo" })
			.click();
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			"boca-juniors",
		);
		expect(
			await page.evaluate((k) => localStorage.getItem(k), PREF),
		).toBeNull();
	});

	test("sin favorito el toggle no aparece en Ajustes", async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, null);
		await page.goto("/es");
		await page.getByRole("button", { name: "Abrir ajustes" }).click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await expect(page.getByRole("switch")).toHaveCount(0);
	});

	test("quitar el favorito (Ajustes > Mi equipo) vuelve al tema y al layout de siempre", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, "san-lorenzo", { "futbolytics:theme": "light" });
		await page.goto("/es");
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			"san-lorenzo",
		);
		await expect(page.locator("html")).toHaveAttribute(
			"data-fav-team",
			"san-lorenzo",
		);
		await page.getByRole("button", { name: "Abrir ajustes" }).click();
		await page.getByRole("button", { name: "Quitar de favoritos" }).click();
		const html = page.locator("html");
		await expect(html).not.toHaveAttribute("data-team-theme", /.*/);
		await expect(html).not.toHaveAttribute("data-fav", /.*/);
		await expect(html).not.toHaveAttribute("data-fav-team", /.*/);
		await expect(page.locator(".bnr-fav")).toBeHidden();
		await expect(page.locator("body")).toHaveCSS(
			"background-color",
			rgb("#e8eee6"),
		);
		expect(
			await page.evaluate(() =>
				localStorage.getItem("futbolytics:favorite-team"),
			),
		).toBeNull();
	});

	test("no queda 'Mi equipo' como seccion aparte: el favorito es solo la carta del banner", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors");
		await page.goto("/es");
		await expect(page.locator(".bnr-fav .bn-hero")).toBeVisible();
		await expect(page.locator("#mi-equipo")).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: "Quitar de favoritos" }),
		).toHaveCount(0);
	});
});

test.describe("inicio con favorito: movil (390px)", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

	test("la carta del favorito va arriba de todo y el campeon sigue en la grilla", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors");
		await page.goto("/es");
		const lista = page.locator("ul.bnr");
		await expect(lista.locator(".bnr-fav .bn-hero")).toBeVisible();

		const items = lista.locator("> li:visible");
		// Favorito + campeon/lider anual + 2 lideres de zona.
		expect(await items.count()).toBeGreaterThanOrEqual(4);
		const caja = async (i: number) => {
			const b = await items.nth(i).boundingBox();
			if (!b) throw new Error("sin caja");
			return b;
		};
		const [fav, hero, a, b] = [
			await caja(0),
			await caja(1),
			await caja(2),
			await caja(3),
		];
		const ancho = (await lista.boundingBox())?.width ?? 0;
		expect(fav.width).toBeGreaterThan(ancho - 2);
		expect(hero.width).toBeGreaterThan(ancho - 2);
		expect(fav.y).toBeLessThan(hero.y);
		expect(a.y).toBeGreaterThan(hero.y);
		expect(Math.abs(a.y - b.y)).toBeLessThan(1);

		// El favorito es el primer banner de la lista y se llama "Mi equipo".
		await expect(items.nth(0).locator(".bn-name")).toHaveText("Boca Juniors");
		await expect(items.nth(0).locator(".bn-t-short")).toHaveText("Mi equipo");

		// Sin scroll horizontal.
		const sobra = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sobra).toBeLessThanOrEqual(0);
	});

	test("el dorso de la carta del favorito tiene los datos y el enlace a la ficha", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors");
		await page.goto("/es");
		const carta = page.locator(".bnr-fav .bn-flip");
		await carta
			.getByRole("button", { name: /Ver datos de Boca Juniors/ })
			.click();
		await expect(carta).toHaveAttribute("data-flipped", "true");
		await expect(carta.locator(".bn-back")).toContainText(/PJ \d+/);
		await expect(carta.locator(".bn-back")).toContainText(/GF \d+ · GC \d+/);
		// El dorso lleva el mosaico de escudos, no el escudo suelto.
		await expect(carta.locator(".bn-back .bn-back-stage")).toBeVisible();
		await expect(carta.locator(".bn-back .bn-crest")).toHaveCount(0);
		const enlace = carta.getByRole("link", { name: /^Ver equipo/ });
		await expect(enlace).toHaveAttribute("href", /\/equipos\/boca-juniors$/);
	});
});

test.describe("inicio con favorito: escritorio (1440px)", () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test("dos columnas: la carta grande a la izquierda y los otros banners chicos apilados a la derecha", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors");
		await page.goto("/es");
		const lista = page.locator("ul.bnr");
		await expect(lista.locator(".bnr-fav .bn-hero")).toBeVisible();
		const items = lista.locator("> li:visible");
		expect(await items.count()).toBe(4);
		const cajas = await Promise.all(
			[0, 1, 2, 3].map(async (i) => {
				const b = await items.nth(i).boundingBox();
				if (!b) throw new Error("sin caja");
				return b;
			}),
		);
		const [fav, ...otros] = cajas;
		for (const o of otros) {
			// Columna derecha: a la derecha de la carta, todos con el mismo x y ancho.
			expect(o.x).toBeGreaterThan(fav.x + fav.width);
			expect(Math.abs(o.x - otros[0].x)).toBeLessThan(1);
			expect(Math.abs(o.width - otros[0].width)).toBeLessThan(1);
			// Version chica: mucho mas bajos que la carta y mas anchos que altos.
			expect(o.height).toBeLessThan(fav.height / 2);
			expect(o.width).toBeGreaterThan(o.height * 2);
		}
		// Apilados, en orden y sin superponerse.
		for (let i = 1; i < otros.length; i++) {
			expect(otros[i].y).toBeGreaterThanOrEqual(
				otros[i - 1].y + otros[i - 1].height - 1,
			);
		}
		// La carta del favorito ocupa el alto de la columna.
		const ultimo = otros[otros.length - 1];
		expect(
			Math.abs(fav.y + fav.height - (ultimo.y + ultimo.height)),
		).toBeLessThan(2);
		// Sin scroll horizontal.
		const sobra = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sobra).toBeLessThanOrEqual(0);
	});

	test("sin favorito el inicio no cambia: tres columnas parejas", async ({
		page,
	}) => {
		await favorito(page, null);
		await page.goto("/es");
		const items = page.locator("ul.bnr > li:visible");
		expect(await items.count()).toBe(3);
		const [a, b] = await Promise.all(
			[0, 1].map((i) => items.nth(i).boundingBox()),
		);
		expect(Math.abs((a?.y ?? 0) - (b?.y ?? 99))).toBeLessThan(1);
	});
});

/**
 * El favorito no se repite en los banners de "otros equipos": si ya aparece por
 * ser campeon o lider (anual o de zona), esos banners se ocultan y la grilla se
 * reacomoda sin huecos. En la base E2E: banner principal = independiente
 * (lider anual), zona A = independiente, zona B = newells-old-boys.
 */
async function visibles(page: Page) {
	const lista = page.locator("ul.bnr");
	await expect(lista.locator(".bnr-fav .bn-hero")).toBeVisible();
	const items = lista.locator("> li:visible");
	const n = await items.count();
	return Promise.all(
		Array.from({ length: n }, async (_, i) => {
			const li = items.nth(i);
			const b = await li.boundingBox();
			if (!b) throw new Error("sin caja");
			return {
				...b,
				team: await li.getAttribute("data-team"),
				banner: await li.getAttribute("data-banner"),
			};
		}),
	);
}

test.describe("favorito sin repetir en los banners (escritorio 1440px)", () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test("favorito = lider anual y de zona A: queda solo el banner del otro equipo, ocupando el alto de la carta", async ({
		page,
	}) => {
		await favorito(page, "independiente");
		await page.goto("/es");
		const [fav, ...otros] = await visibles(page);
		expect(otros).toHaveLength(1);
		expect(otros[0].team).toBe("newells-old-boys");
		expect(otros[0].x).toBeGreaterThan(fav.x + fav.width);
		// Sin huecos: el unico banner llena el alto de la carta del favorito.
		expect(Math.abs(otros[0].y - fav.y)).toBeLessThan(2);
		expect(
			Math.abs(otros[0].y + otros[0].height - (fav.y + fav.height)),
		).toBeLessThan(2);
		// Y no queda ningun banner del favorito en la grilla (solo su carta).
		await expect(
			page.locator('ul.bnr > li[data-team="independiente"]:visible'),
		).toHaveCount(0);
		await expect(page.locator(".bnr-fav .bn-name")).toHaveText("Independiente");
	});

	test("favorito = lider de la zona B: quedan los dos banners de independiente, apilados y parejos", async ({
		page,
	}) => {
		await favorito(page, "newells-old-boys");
		await page.goto("/es");
		const [fav, ...otros] = await visibles(page);
		expect(otros.map((o) => o.banner)).toEqual(["hero", "zone-A"]);
		for (const o of otros) expect(o.team).toBe("independiente");
		expect(Math.abs(otros[0].height - otros[1].height)).toBeLessThan(2);
		expect(otros[1].y).toBeGreaterThanOrEqual(otros[0].y + otros[0].height - 1);
		// Los dos juntos ocupan exactamente el alto de la carta del favorito.
		expect(Math.abs(otros[0].y - fav.y)).toBeLessThan(2);
		expect(
			Math.abs(otros[1].y + otros[1].height - (fav.y + fav.height)),
		).toBeLessThan(2);
		await expect(
			page.locator('ul.bnr > li[data-team="newells-old-boys"]:visible'),
		).toHaveCount(0);
	});

	test("favorito cualquiera (boca no esta en ningun banner): no se oculta nada", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors");
		await page.goto("/es");
		const [, ...otros] = await visibles(page);
		expect(otros.map((o) => o.banner)).toEqual(["hero", "zone-A", "zone-B"]);
	});

	test("la version chica crece cuando quedan pocos banners (menos vacio)", async ({
		page,
	}) => {
		await favorito(page, "independiente");
		await page.goto("/es");
		const solo = await page
			.locator('ul.bnr > li[data-banner="zone-B"] .bn-name')
			.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
		// Con otro favorito (que no figura en ningun banner) vuelven los tres.
		await page.evaluate(() =>
			document.documentElement.setAttribute("data-fav-team", "boca-juniors"),
		);
		const tres = await page
			.locator('ul.bnr > li[data-banner="zone-B"] .bn-name')
			.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
		expect(solo).toBeGreaterThan(tres);
	});
});

test.describe("favorito sin repetir en los banners (movil 390px)", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

	test("favorito = lider anual y de zona A: la carta va arriba y el otro lider ocupa todo el ancho", async ({
		page,
	}) => {
		await favorito(page, "independiente");
		await page.goto("/es");
		const [fav, ...otros] = await visibles(page);
		const ancho = (await page.locator("ul.bnr").boundingBox())?.width ?? 0;
		expect(otros).toHaveLength(1);
		expect(otros[0].team).toBe("newells-old-boys");
		expect(fav.width).toBeGreaterThan(ancho - 2);
		// Un lider suelto no deja un hueco al lado: ocupa las dos columnas.
		expect(otros[0].width).toBeGreaterThan(ancho - 2);
		expect(otros[0].y).toBeGreaterThan(fav.y);
		const sobra = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sobra).toBeLessThanOrEqual(0);
	});

	test("favorito = lider de la zona B: el campeon sigue y el lider restante ocupa todo el ancho", async ({
		page,
	}) => {
		await favorito(page, "newells-old-boys");
		await page.goto("/es");
		const [fav, hero, zonaA] = await visibles(page);
		const ancho = (await page.locator("ul.bnr").boundingBox())?.width ?? 0;
		expect(hero.banner).toBe("hero");
		expect(zonaA.banner).toBe("zone-A");
		expect(fav.y).toBeLessThan(hero.y);
		expect(hero.y).toBeLessThan(zonaA.y);
		expect(zonaA.width).toBeGreaterThan(ancho - 2);
	});

	test("favorito cualquiera: la grilla de siempre (lideres lado a lado)", async ({
		page,
	}) => {
		await favorito(page, "boca-juniors");
		await page.goto("/es");
		const [, , a, b] = await visibles(page);
		expect(Math.abs(a.y - b.y)).toBeLessThan(1);
		expect(b.x).toBeGreaterThan(a.x + a.width - 1);
	});
});

const EXTREMOS = [
	// Con carta (estan en la base E2E): azul y oro; azul marino muy oscuro.
	["boca-juniors", "azul y oro"],
	["san-lorenzo", "azul muy oscuro"],
	// Con carta y sin sus banners repetidos (lider anual y de zona; lider de zona).
	["independiente", "rojo, lider anual"],
	["newells-old-boys", "rojo y negro, lider de zona"],
	// Solo tema (sin fila en las tablas de prueba): amarillo muy claro; negro y blanco.
	["aldosivi", "amarillo claro"],
	["central-cordoba-sde", "blanco y negro"],
	// Blanco primario con banda roja (River).
	["river-plate", "blanco y rojo"],
] as const;

test.describe("axe con el tema del favorito (colores extremos)", () => {
	for (const [slug, desc] of EXTREMOS) {
		for (const tema of ["light", "dark"] as const) {
			for (const ancho of [390, 1440] as const) {
				test(`${slug} (${desc}) ${tema} ${ancho}px: sin violaciones graves`, async ({
					page,
				}) => {
					await page.setViewportSize({ width: ancho, height: 900 });
					await favorito(page, slug, { "futbolytics:theme": tema });
					await page.goto("/es");
					await expect(page.locator("html")).toHaveAttribute(
						"data-team-theme",
						slug,
					);
					await expect(page.locator("html")).toHaveAttribute(
						"data-theme",
						tema,
					);
					await expect(page.locator("h1").first()).toBeAttached();
					const { violations } = await new AxeBuilder({ page }).analyze();
					const graves = violations.filter(
						(v) => v.impact === "serious" || v.impact === "critical",
					);
					expect(
						graves.map((v) => ({
							regla: v.id,
							nodos: v.nodes.slice(0, 4).map((n) => ({
								objetivo: n.target,
								resumen: n.failureSummary,
							})),
						})),
					).toEqual([]);
				});
			}
		}
	}
});
