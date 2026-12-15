import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { LIBERTADORES_LIVE, rutaComp, rutaLib } from "./datos";

/**
 * Inicio por competencia: `/{locale}/conmebol/libertadores` es el inicio de la copa
 * (formato `cup-groups-knockout`) y `/es` sigue siendo el de la LPF. Seed: la edicion
 * 2026 real (final Palmeiras 1-0 Estudiantes de La Plata).
 */
const PISO = 12;

async function hidratado(el: Locator) {
	await expect
		.poll(() =>
			el.evaluate((n) =>
				Object.keys(n).some((k) => k.startsWith("__reactProps")),
			),
		)
		.toBe(true);
}

async function abrirAjustes(page: Page) {
	const ancho = page.viewportSize()?.width ?? 1280;
	if (ancho < 1024) {
		const mas = page.getByRole("button", { name: "Más", exact: true });
		await hidratado(mas);
		await mas.click();
		await page.getByRole("button", { name: "Ajustes", exact: true }).click();
	} else {
		const fab = page.getByRole("button", { name: "Abrir ajustes" });
		await hidratado(fab);
		await fab.click();
	}
	const dialogo = page.getByRole("dialog", { name: "Ajustes" });
	await expect(dialogo).toBeVisible();
	return dialogo;
}

async function favorito(page: Page, slug: string) {
	await page.addInitScript((s) => {
		try {
			localStorage.setItem("futbolytics:favorite-team", s);
		} catch {}
	}, slug);
}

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
	const sobra = await page.evaluate(
		() =>
			document.documentElement.scrollWidth -
			document.documentElement.clientWidth,
	);
	expect(sobra).toBeLessThanOrEqual(0);
}

test.describe("inicio de la Libertadores", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");

	for (const ancho of [1440, 390]) {
		test(`orden y contenido a ${ancho}px`, async ({ page }) => {
			await page.setViewportSize({ width: ancho, height: 900 });
			const res = await page.goto(rutaLib("es"));
			expect(res?.status()).toBe(200);
			await expect(
				page.getByRole("heading", { level: 1, name: "Copa Libertadores" }),
			).toBeAttached();
			await expect(page.getByText("Final · 2026")).toBeVisible();

			// Un solo banner: el campeon de la copa (ganador de la final), sin cifras.
			const banners = page.locator("ul.bnr > li[data-banner]");
			await expect(banners).toHaveCount(1);
			await expect(banners.first()).toHaveAttribute("data-banner", "copa");
			await expect(banners.first()).toHaveAttribute("data-team", "palmeiras");
			await expect(banners.first()).toContainText("Campeón Libertadores 2026");
			await expect(banners.first().locator(".bn-num, .bn-detail")).toHaveCount(
				0,
			);
			// Nada de la liga: ni lideres de zona, ni campeon de Liga/torneo, ni promedios.
			await expect(page.locator("[data-banner^='zone-']")).toHaveCount(0);
			await expect(page.locator("[data-banner='liga']")).toHaveCount(0);
			await expect(page.locator("[data-banner^='torneo-']")).toHaveCount(0);
			await expect(page.getByText(/Apertura|Clausura|Zona [AB]/)).toHaveCount(
				0,
			);
			await expect(page.getByRole("link", { name: "Promedios" })).toHaveCount(
				0,
			);

			// Los 8 grupos de 4, con los 2 primeros clasificados.
			const grupos = page.locator("section[aria-labelledby=grupos] h3");
			await expect(grupos).toHaveCount(8);
			await expect(
				page.getByRole("table", { name: /Grupo A/ }).locator("tbody tr:has(a)"),
			).toHaveCount(4);

			// Orden: banner, grupos, proximos, ultimos.
			const ids = await page
				.locator("main section[aria-labelledby]")
				.evaluateAll((els) =>
					els.map((e) => e.getAttribute("aria-labelledby")),
				);
			expect(ids).toEqual(["kpis", "grupos", "proximos", "ultimos"]);
			// Ultimos resultados: la final es el primero.
			await expect(
				page.locator("section[aria-labelledby=ultimos] li").first(),
			).toContainText("Final");

			await sinScrollHorizontal(page);
			expect(await textosChicos(page)).toEqual([]);
		});
	}

	test("navegacion: Inicio y la marca apuntan al inicio de la copa; Equipos no cambia; sin Promedios", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(rutaLib("es", "fixture"));
		const nav = page.getByRole("navigation", { name: "Principal" });
		await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute(
			"href",
			rutaLib("es"),
		);
		await expect(nav.getByRole("link", { name: "Promedios" })).toHaveCount(0);
		await expect(
			page.getByRole("link", { name: /Copa Libertadores, ir al inicio/ }),
		).toHaveAttribute("href", rutaLib("es"));
		await nav.getByRole("link", { name: "Inicio" }).click();
		await page.waitForURL(`**${rutaLib("es")}`);
		await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute(
			"aria-current",
			"page",
		);
	});

	test("navegacion movil: Inicio de la barra inferior va al inicio de la copa", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(rutaLib("es", "tablas"));
		const barra = page.locator(".bnav");
		await expect(barra.getByRole("link", { name: "Inicio" })).toHaveAttribute(
			"href",
			rutaLib("es"),
		);
	});

	test("SEO: title, description, canonical y hreflang propios", async ({
		page,
	}) => {
		await page.goto(rutaLib("es"));
		await expect(page).toHaveTitle(/Copa Libertadores: grupos/);
		await expect(page.locator('meta[name="description"]')).toHaveAttribute(
			"content",
			/Copa Libertadores/,
		);
		const canonical = await page
			.locator('link[rel="canonical"]')
			.getAttribute("href");
		expect(new URL(canonical ?? "").pathname).toBe(rutaLib("es"));
		const en = await page
			.locator('link[rel="alternate"][hreflang="en"]')
			.getAttribute("href");
		expect(new URL(en ?? "").pathname).toBe(rutaLib("en"));
		await page.goto(rutaLib("en"));
		await expect(page).toHaveTitle(/Copa Libertadores: groups/);
	});

	test("el pie 'Datos al' pertenece a la competencia mostrada", async ({
		page,
	}) => {
		// Sin sync registrado de la copa en el seed, el pie no inventa la hora de la LPF.
		await page.goto(rutaLib("es"));
		await expect(page.getByText("Datos actualizados al")).toHaveCount(0);
	});

	for (const tema of ["light", "dark"] as const) {
		test(`axe en tema ${tema} (1440 y 390)`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
				} catch {}
			}, tema);
			for (const ancho of [1440, 390]) {
				await page.setViewportSize({ width: ancho, height: 900 });
				await page.goto(rutaLib("es"));
				await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
				const { violations } = await new AxeBuilder({ page }).analyze();
				expect(
					violations
						.filter((v) => v.impact === "serious" || v.impact === "critical")
						.map((v) => ({
							regla: v.id,
							nodos: v.nodes.map((n) => n.target.join(" ")),
						})),
				).toEqual([]);
			}
		});
	}

	test("el encabezado usa la variante del logo para fondo oscuro sobre una placa oscura", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(rutaLib("es"));
		const logo = page.locator("header.brand-bar .logo-plate img");
		await expect(logo).toHaveAttribute(
			"src",
			"/competitions/conmebol-libertadores-dark.webp",
		);
		const bg = await page
			.locator("header.brand-bar .logo-plate")
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(bg).toBe("rgb(26, 26, 26)");
	});
});

test.describe("cambio de competencia desde Ajustes", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");
	test.use({ viewport: { width: 1280, height: 900 } });

	test("desde el inicio de la LPF va al inicio de la copa y vuelve a /es", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/es");
		const dialogo = await abrirAjustes(page);
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "CONMEBOL" })
			.click();
		await page.waitForURL(`**${rutaLib("es")}`);
		await expect(
			page.getByRole("heading", { level: 1, name: "Copa Libertadores" }),
		).toBeAttached();
		// Recuerda la eleccion (cookie y localStorage).
		await expect
			.poll(() =>
				page.evaluate(() => localStorage.getItem("futbolytics:competition")),
			)
			.toBe("CONMEBOL.libertadores");
		// El panel de Ajustes sigue abierto tras navegar (vive en el layout).
		await expect(dialogo).toBeVisible();
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "Argentina" })
			.click();
		await page.waitForURL(/\/es$/);
		await expect(
			page.getByRole("heading", { level: 1, name: "Liga Profesional" }),
		).toBeAttached();
	});

	test("desde tablas de la LPF va a las tablas de la copa; desde promedios cae en tablas", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto(rutaComp("es", "tablas"));
		let dialogo = await abrirAjustes(page);
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "CONMEBOL" })
			.click();
		await page.waitForURL(`**${rutaLib("es", "tablas")}`);
		await page.goto(rutaComp("es", "promedios"));
		dialogo = await abrirAjustes(page);
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "CONMEBOL" })
			.click();
		await page.waitForURL(`**${rutaLib("es", "tablas")}`);
		// Y de la copa de vuelta a Promedios: la seccion de la copa que no existe no se ofrece.
		await expect(page.getByRole("link", { name: "Promedios" })).toHaveCount(0);
	});

	test("/es sigue siendo la LPF aunque la ultima visitada sea la copa", async ({
		page,
	}) => {
		await page.goto(rutaLib("es"));
		await page.goto("/es");
		await expect(
			page.getByRole("heading", { level: 1, name: "Liga Profesional" }),
		).toBeAttached();
		await expect(page.locator("#zonas")).toBeVisible();
		await expect(page.locator("[data-banner^='zone-']").first()).toBeVisible();
	});
});

test.describe("favorito en el inicio de la copa", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");

	for (const ancho of [1440, 390]) {
		test(`un favorito que juega la copa tiene carta y no repite su banner (${ancho}px)`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: ancho, height: 900 });
			await favorito(page, "palmeiras");
			await page.goto(rutaLib("es"));
			const carta = page.locator("li.bnr-fav");
			await expect(carta).toContainText("Mi equipo");
			await expect(carta).toBeVisible();
			// El campeon es el favorito: su banner se oculta (la carta ya lo muestra).
			await expect(page.locator("li[data-banner='copa']")).toBeHidden();
			await expect(carta).toContainText("Grupo F");
			await sinScrollHorizontal(page);
			expect(await textosChicos(page)).toEqual([]);
		});
	}

	test("un favorito que NO juega la copa: sin carta, pero con su tema de colores y sin hueco", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, "belgrano");
		await page.goto(rutaLib("es"));
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			"belgrano",
		);
		await expect(page.locator("html")).not.toHaveAttribute("data-fav", "1");
		await expect(page.locator("li.bnr-fav")).toBeHidden();
		// El banner del campeon sigue a la vista y la grilla no reserva la columna del favorito.
		await expect(page.locator("li[data-banner='copa']")).toBeVisible();
	});
});

test.describe("la LPF no cambia", () => {
	test("el inicio de la LPF sigue con su contenido y /es/ar/liga-profesional redirige a /es", async ({
		page,
		request,
	}) => {
		const r = await request.get("/es/ar/liga-profesional", { maxRedirects: 0 });
		expect(r.status()).toBe(307);
		await page.goto("/es");
		await expect(page.locator("#kpis")).toBeAttached();
		await expect(page.locator("#zonas")).toBeVisible();
		await expect(page.locator("#proximos")).toBeVisible();
		await expect(page.locator("#ultimos")).toBeVisible();
	});
});
