import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { contrastRatio, parseHex } from "../../lib/contrast";
import { getTeamColors } from "../../lib/teams";
import { deriveTeamTheme, type ThemeMode } from "../../lib/ui/team-theme";
import { EQUIPOS, rutaComp } from "./datos";

/**
 * Tema del favorito en tablas y cartas: sin borde de color, filas alternadas con
 * los dos colores del equipo (texto y numero con AA), la pill "Mi equipo" solo en
 * "Proximos partidos", y axe con cuatro equipos (blanco y rojo, azul y oro,
 * amarillo claro, blanco y negro) en claro y oscuro, a 390 y 1440.
 */
const FAVORITO = EQUIPOS[0].slug;
const CUATRO = [
	"river-plate",
	"boca-juniors",
	"aldosivi",
	"central-cordoba-sde",
] as const;

async function favorito(page: Page, slug: string | null, tema: ThemeMode) {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.addInitScript(
		([s, t]) => {
			try {
				if (s) localStorage.setItem("futbolytics:favorite-team", s as string);
				localStorage.setItem("futbolytics:theme", t as string);
			} catch {}
		},
		[slug, tema] as const,
	);
}

const rgb = (hex: string) => {
	const n = Number.parseInt(hex.slice(1), 16);
	return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const hexOf = (css: string) => {
	const [r, g, b] = (css.match(/\d+/g) ?? []).map(Number);
	return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

test.describe("tablas y cartas sin borde de color con el tema del favorito", () => {
	for (const tema of ["light", "dark"] as const) {
		test(`el marco de tablas y cartas es el de siempre (${tema})`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			await favorito(page, "boca-juniors", tema);
			await page.goto(rutaComp("es", "tablas"));
			await expect(page.locator("html")).toHaveAttribute(
				"data-team-theme",
				"boca-juniors",
			);
			const marcos = await page
				.locator(".tbl, .card, .page-hero, .match-list, .squad-head")
				.evaluateAll((els) =>
					els.map((el) => {
						const cs = getComputedStyle(el);
						return {
							clase: el.className,
							color: cs.borderTopColor,
							ancho: cs.borderTopWidth,
						};
					}),
				);
			expect(marcos.length).toBeGreaterThan(0);
			for (const m of marcos)
				expect(m.color, `${m.clase} ${m.ancho}`).toBe(rgb("#0d0d0d"));
		});
	}

	test("la ficha del equipo (cartas y tablas) tampoco agrega borde de color", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, "boca-juniors", "light");
		await page.goto(`/es/equipos/${FAVORITO}`);
		const marcos = await page
			.locator(".tbl, .card, .lineup, .vs-balance")
			.evaluateAll((els) =>
				els.map((el) => getComputedStyle(el).borderTopColor),
			);
		expect(marcos.length).toBeGreaterThan(0);
		for (const c of marcos) expect(c).toBe(rgb("#0d0d0d"));
	});
});

test.describe("tablas: filas alternadas con los dos colores del equipo", () => {
	for (const slug of CUATRO) {
		for (const tema of ["light", "dark"] as const) {
			test(`${slug} ${tema}: cebra primario/secundario con texto AA y numero en el otro color`, async ({
				page,
			}) => {
				await page.setViewportSize({ width: 1440, height: 900 });
				await favorito(page, slug, tema);
				await page.goto(rutaComp("es", "tablas"));
				const t = deriveTeamTheme(getTeamColors(slug), tema);
				await expect(page.locator("html")).toHaveAttribute(
					"data-team-theme",
					slug,
				);
				// Filas de datos de la primera tabla (sin la linea de corte ni la fila del favorito).
				const filas = await page
					.locator(".data-table")
					.first()
					.locator("tbody tr:not(.cutline):not(.is-favorite)")
					.evaluateAll((trs) =>
						trs.map((tr) => {
							const celda = tr.querySelector("td, th") as HTMLElement;
							const cs = getComputedStyle(celda);
							const chip = tr.querySelector(".pos-chip") as HTMLElement | null;
							return {
								fondo: cs.backgroundColor,
								texto: cs.color,
								chip: chip ? getComputedStyle(chip).color : null,
								zona: tr.classList.contains("tone-playoff"),
								indice: Array.from(tr.parentElement?.children ?? [])
									.filter((x) => !x.classList.contains("cutline"))
									.indexOf(tr),
							};
						}),
					);
				expect(filas.length).toBeGreaterThanOrEqual(2);
				for (const f of filas) {
					const a = f.indice % 2 === 0;
					expect(hexOf(f.fondo), `fila ${f.indice}`).toBe(
						a ? t["row-a"] : t["row-b"],
					);
					expect(hexOf(f.texto)).toBe(a ? t["row-a-ink"] : t["row-b-ink"]);
					expect(
						contrastRatio(parseHex(hexOf(f.texto)), parseHex(hexOf(f.fondo))),
					).toBeGreaterThanOrEqual(4.5);
					if (f.chip && !f.zona)
						expect(hexOf(f.chip)).toBe(a ? t["row-a-num"] : t["row-b-num"]);
				}
				// Alternan: aparece cada fondo que corresponde a las posiciones presentes.
				const esperados = new Set(
					filas.map((f) => (f.indice % 2 === 0 ? t["row-a"] : t["row-b"])),
				);
				expect(new Set(filas.map((f) => hexOf(f.fondo)))).toEqual(esperados);
			});
		}
	}

	test("sin favorito la tabla es la de siempre (sin los colores de ningun equipo)", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await favorito(page, null, "light");
		await page.goto(rutaComp("es", "tablas"));
		await expect(page.locator("html")).not.toHaveAttribute(
			"data-team-theme",
			/.*/,
		);
		const fondos = await page
			.locator(".data-table")
			.first()
			.locator("tbody tr:not(.cutline) > td:nth-child(3)")
			.evaluateAll((tds) =>
				tds.map((td) => getComputedStyle(td).backgroundColor),
			);
		for (const f of fondos) expect(f).not.toBe(rgb("#07458c"));
		const marco = await page
			.locator(".tbl")
			.first()
			.evaluate((el) => getComputedStyle(el).borderTopColor);
		expect(marco).toBe(rgb("#0d0d0d"));
	});

	test("movil (390px): la cebra del tema y el scroll horizontal no se rompen", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await favorito(page, "boca-juniors", "dark");
		await page.goto(rutaComp("es", "tablas"));
		const t = deriveTeamTheme(getTeamColors("boca-juniors"), "dark");
		const fondo = await page
			.locator(".data-table tbody tr:not(.cutline):not(.is-favorite) > td")
			.first()
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect([t["row-a"], t["row-b"]]).toContain(hexOf(fondo));
		const sobra = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sobra).toBeLessThanOrEqual(0);
	});
});

test.describe('la pill "Mi equipo" solo va en Proximos partidos', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test("inicio: aparece en proximos y no en ultimos resultados", async ({
		page,
	}) => {
		await favorito(page, FAVORITO, "light");
		await page.goto("/es");
		const proximos = page.locator("section[aria-labelledby='proximos']");
		await expect(proximos.locator(".mcard-fav").first()).toHaveText(
			"Juega tu equipo",
		);
		const ultimos = page.locator("section[aria-labelledby='ultimos']");
		await expect(ultimos.locator(".mcard").first()).toBeVisible();
		await expect(ultimos.locator(".mcard-fav")).toHaveCount(0);
		await expect(ultimos.getByText("Juega tu equipo")).toHaveCount(0);
		// El anillo de resaltado del favorito sigue en sus resultados, sin etiqueta.
		await expect(ultimos.locator(".mcard-fav-ring").first()).toBeAttached();
	});

	test("fixture completo: ni pill en las filas ni en las cartas de resultados", async ({
		page,
	}) => {
		await favorito(page, FAVORITO, "light");
		await page.goto(rutaComp("es", "fixture"));
		await expect(page.locator("h1").first()).toBeAttached();
		await expect(page.locator(".mcard-fav")).toHaveCount(0);
		// Las cartas de programados y de resultados existen (el favorito juega), sin la pill.
		await expect(page.locator(".mcard").first()).toBeVisible();
		await expect(page.getByText("Juega tu equipo")).toHaveCount(0);
	});

	test("llaves: los cruces del favorito no llevan la pill", async ({
		page,
	}) => {
		await favorito(page, FAVORITO, "light");
		await page.goto(rutaComp("es", "llaves"));
		await expect(page.locator(".tie").first()).toBeVisible();
		await expect(
			page.locator('.tie[data-favorite="true"]').first(),
		).toBeAttached();
		await expect(page.locator(".tie").getByText("Mi equipo")).toHaveCount(0);
	});

	test("tablas: queda la estrella del favorito (con su texto para lectores), no la pill", async ({
		page,
	}) => {
		await favorito(page, FAVORITO, "light");
		await page.goto(rutaComp("es", "tablas"));
		await expect(page.locator(".mcard-fav")).toHaveCount(0);
		await expect(
			page.locator('tr[data-favorite="true"] svg').first(),
		).toBeAttached();
	});

	test("ficha del equipo: el proximo partido (Proximos partidos) conserva su pill", async ({
		page,
	}) => {
		await favorito(page, FAVORITO, "light");
		await page.goto(`/es/equipos/${FAVORITO}`);
		await expect(page.locator(".mcard-fav").first()).toHaveText(
			"Juega tu equipo",
		);
	});
});

test.describe("axe con el tema del favorito en inicio y tablas", () => {
	for (const slug of CUATRO) {
		for (const tema of ["light", "dark"] as const) {
			for (const ancho of [390, 1440] as const) {
				for (const ruta of ["/es", "/es/tablas"] as const) {
					test(`${slug} ${tema} ${ancho}px ${ruta}: sin violaciones graves`, async ({
						page,
					}) => {
						await page.setViewportSize({ width: ancho, height: 900 });
						await favorito(page, slug, tema);
						await page.goto(ruta);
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
	}
});
