import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { EQUIPOS_TODOS, LIBERTADORES_LIVE, rutaComp, rutaLib } from "./datos";

/**
 * Equipos por competencia: `/{locale}/{scope}/{comp}/equipos` lista los clubes de
 * `season_teams` de ESA competencia (LPF 30; Libertadores 47: 40 extranjeros y 7
 * argentinos que tambien juegan la LPF). `/{locale}/equipos` sigue siendo la lista
 * global (70 clubes), las fichas y el favorito son globales.
 */
const EN_AMBAS = ["boca-juniors", "estudiantes-de-la-plata", "rosario-central"];
const SOLO_LPF = "belgrano";
const SOLO_COPA = "flamengo";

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
	const fab = page.getByRole("button", { name: "Abrir ajustes" });
	await hidratado(fab);
	await fab.click();
	const dialogo = page.getByRole("dialog", { name: "Ajustes" });
	await expect(dialogo).toBeVisible();
	return dialogo;
}

async function slugs(page: Page): Promise<string[]> {
	await expect(page.locator(".tcar > li").first()).toBeAttached();
	return page
		.locator(".tcar > li a.tc-link")
		.evaluateAll((els) =>
			els.map((a) => (a.getAttribute("href") ?? "").split("/").pop() ?? ""),
		);
}

test.describe("equipos por competencia", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");

	test("LPF: 30 cartas, ninguna de la copa; carrusel y encabezado", async ({
		page,
	}) => {
		const res = await page.goto(rutaComp("es", "equipos"));
		expect(res?.status()).toBe(200);
		await expect(page.locator(".tcar > li")).toHaveCount(EQUIPOS_TODOS.length);
		const lista = await slugs(page);
		expect(lista).toContain(SOLO_LPF);
		expect(lista).not.toContain(SOLO_COPA);
		await expect(page).toHaveTitle(/Equipos de la Liga Profesional/);
		await expect(
			page.getByRole("navigation", { name: "Principal" }).getByRole("link", {
				name: "Equipos",
				exact: true,
			}),
		).toHaveAttribute("aria-current", "page");
	});

	test("Libertadores: 47 cartas con los argentinos que juegan la copa; sin clubes que solo juegan la LPF", async ({
		page,
	}) => {
		const res = await page.goto(rutaLib("es", "equipos"));
		expect(res?.status()).toBe(200);
		await expect(page.locator(".tcar > li")).toHaveCount(47);
		const lista = await slugs(page);
		expect(lista).toContain(SOLO_COPA);
		expect(lista).not.toContain(SOLO_LPF);
		await expect(page).toHaveTitle(/Equipos de la Copa Libertadores/);
	});

	test("un club que juega en dos competencias aparece en ambas listas", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "equipos"));
		const lpf = await slugs(page);
		await page.goto(rutaLib("es", "equipos"));
		const copa = await slugs(page);
		for (const slug of EN_AMBAS) {
			expect(lpf, `${slug} en la LPF`).toContain(slug);
			expect(copa, `${slug} en la copa`).toContain(slug);
		}
	});

	test("la lista global /es/equipos sigue con todos (70) y las fichas son globales", async ({
		page,
	}) => {
		await page.goto("/es/equipos");
		await expect(page.locator(".tcar > li")).toHaveCount(70);
		const res = await page.goto(`/es/equipos/${SOLO_COPA}`);
		expect(res?.status()).toBe(200);
	});

	test("copa: orden por grupo (sin tabla anual), cifras de la fase de grupos", async ({
		page,
	}) => {
		await page.goto(rutaLib("es", "equipos"));
		const orden = page.getByRole("group", { name: "Ordenar equipos" });
		await expect(orden.getByRole("button")).toHaveCount(2);
		await expect(
			orden.getByRole("button", { name: "Por grupo" }),
		).toBeVisible();
		await expect(
			orden.getByRole("button", { name: "Tabla anual" }),
		).toHaveCount(0);
		// Palmeiras: 6 partidos de grupos.
		const carta = page.locator(".tcar > li", { hasText: "Palmeiras" }).first();
		await expect(carta.locator(".tc-stat").first()).toContainText("6");
	});

	test("LPF: conserva los tres ordenes (alfabetico, anual, zona)", async ({
		page,
	}) => {
		await page.goto(rutaComp("es", "equipos"));
		const orden = page.getByRole("group", { name: "Ordenar equipos" });
		await expect(orden.getByRole("button")).toHaveCount(3);
	});

	test("ingles: titulo y orden por grupo", async ({ page }) => {
		await page.goto(rutaLib("en", "equipos"));
		await expect(page).toHaveTitle(/Copa Libertadores teams/);
		await expect(page.getByRole("button", { name: "By group" })).toBeVisible();
	});

	test("SEO: canonical propio y sitemap con ambas listas (y la global)", async ({
		page,
		request,
	}) => {
		await page.goto(rutaLib("es", "equipos"));
		const canonical = await page
			.locator('link[rel="canonical"]')
			.getAttribute("href");
		expect(new URL(canonical ?? "").pathname).toBe(rutaLib("es", "equipos"));
		const xml = await (await request.get("/sitemap.xml")).text();
		for (const ruta of [
			rutaComp("es", "equipos"),
			rutaLib("es", "equipos"),
			"/es/equipos",
		])
			expect(xml).toContain(`${ruta}<`);
	});

	test("en una competencia inexistente o en preview la ruta da 404", async ({
		request,
	}) => {
		const res = await request.get("/es/xx/nada/equipos");
		expect(res.status()).toBe(404);
	});

	test("axe en claro y oscuro (lista de la copa)", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		for (const tema of ["light", "dark"]) {
			await page.addInitScript((t) => {
				try {
					localStorage.setItem("futbolytics:theme", t);
				} catch {}
			}, tema);
			await page.goto(rutaLib("es", "equipos"));
			await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(
				violations
					.filter((v) => v.impact === "serious" || v.impact === "critical")
					.map((v) => v.id),
			).toEqual([]);
		}
	});
});

test.describe("cambio de competencia desde Ajustes: equipos", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");
	test.use({ viewport: { width: 1280, height: 900 } });

	test("de los equipos de la LPF a los de la copa y de vuelta", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto(rutaComp("es", "equipos"));
		const dialogo = await abrirAjustes(page);
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "CONMEBOL" })
			.click();
		await page.waitForURL(`**${rutaLib("es", "equipos")}`);
		await expect(page.locator(".tcar > li")).toHaveCount(47);
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "Argentina" })
			.click();
		await page.waitForURL(`**${rutaComp("es", "equipos")}`);
		await expect(page.locator(".tcar > li")).toHaveCount(30);
	});

	test("Equipos del menu va a la lista de la competencia actual", async ({
		page,
	}) => {
		await page.goto(rutaLib("es", "tablas"));
		const nav = page.getByRole("navigation", { name: "Principal" });
		await nav.getByRole("link", { name: "Equipos", exact: true }).click();
		await page.waitForURL(`**${rutaLib("es", "equipos")}`);
		await expect(page.locator(".tcar > li")).toHaveCount(47);
	});

	test("el favorito es global: la estrella de una lista se ve en la otra", async ({
		page,
	}) => {
		await page.addInitScript(() => {
			try {
				localStorage.setItem("futbolytics:favorite-team", "boca-juniors");
			} catch {}
		});
		await page.goto(rutaLib("es", "equipos"));
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			"boca-juniors",
		);
		await page.goto(rutaComp("es", "equipos"));
		await expect(page.locator("html")).toHaveAttribute(
			"data-team-theme",
			"boca-juniors",
		);
	});
});

test.describe("promedios y cambio de competencia", () => {
	test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");
	test.use({ viewport: { width: 1280, height: 900 } });

	test("la copa no ofrece Promedios en el menu ni en la lista de equipos", async ({
		page,
	}) => {
		await page.goto(rutaLib("es", "equipos"));
		await expect(
			page
				.getByRole("navigation", { name: "Principal" })
				.getByRole("link", { name: "Promedios" }),
		).toHaveCount(0);
	});

	test("de Promedios (LPF) a la copa cae en tablas (seccion valida, sin 404)", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto(rutaComp("es", "promedios"));
		const dialogo = await abrirAjustes(page);
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "CONMEBOL" })
			.click();
		await page.waitForURL(`**${rutaLib("es", "tablas")}`);
		await expect(
			page.getByRole("heading", { name: "Grupo A" }).first(),
		).toBeVisible();
		await dialogo
			.getByRole("radiogroup", { name: "Países" })
			.getByRole("radio", { name: "Argentina" })
			.click();
		await page.waitForURL(`**${rutaComp("es", "tablas")}`);
	});
});

/** Los mismos invariantes del carrusel (centrado, teclado, aria-live) con la lista de la copa (47 cartas). */
for (const ancho of [1440, 390]) {
	test.describe(`carrusel de la copa: la activa queda centrada (${ancho})`, () => {
		test.skip(!LIBERTADORES_LIVE, "la competencia esta en preview");
		test.use({ viewport: { width: ancho, height: 900 } });

		test("recorre las 47 cartas con la flecha siguiente", async ({ page }) => {
			const N = 47;
			test.setTimeout(N * 1_500 + 30_000);
			await page.emulateMedia({ reducedMotion: "reduce" });
			await page.goto(rutaLib("es", "equipos"));
			await expect(page.locator(".tcar > li")).toHaveCount(N);
			await page.locator(".tc-flip").first().focus();
			const fallas: string[] = [];
			for (let i = 0; i < N; i++) {
				if (i > 0) await page.keyboard.press("ArrowRight");
				if (i > 0)
					await expect(page.locator("p[aria-live]")).toHaveText(
						new RegExp(`^Carta ${i + 1} de ${N}: `),
					);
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
				const desvio = await page.evaluate((idx) => {
					const ul = document.querySelector(".tcar") as HTMLElement;
					const r = ul.getBoundingClientRect();
					const b = (ul.children[idx] as HTMLElement).getBoundingClientRect();
					return b.left + b.width / 2 - (r.left + ul.clientWidth / 2);
				}, i);
				if ((ancho < 1024 || (i >= 2 && i <= N - 3)) && Math.abs(desvio) > 2)
					fallas.push(`indice ${i}: desvio ${desvio}`);
			}
			expect(fallas).toEqual([]);
		});
	});
}
