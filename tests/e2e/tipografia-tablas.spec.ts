import { expect, type Page, test } from "@playwright/test";
import { EQUIPOS, EQUIPOS_TODOS } from "./datos";

/**
 * Tipografia movil, fase 2: tablas y llaves a 14px con Archivo condensado,
 * jerarquia (puntos en Anton, hora oblicua, item activo en 800) y zonas
 * tactiles de 44px sin crecer las filas. Corre contra el build de produccion.
 */

/** CSS de ANTES (13px, ancho normal, mono 700) para comparar en la misma pagina. */
const CSS_ANTES = `
.team-name,.tie-name{font-size:.8125rem !important;font-stretch:100% !important}
.data-table td.num,.data-table td.text-right,.pos-chip,.tbl-legend{font-size:.8125rem !important}
.data-table td.font-bold.num{font-family:var(--font-mono) !important;font-weight:700 !important;font-size:.8125rem !important;letter-spacing:normal !important}
`;

const NOMBRES = EQUIPOS_TODOS.map((t) => t.name);

/** Lineas que ocupa el texto de cada elemento (por rectangulos del rango). */
async function lineasDe(page: Page, selector: string): Promise<number[]> {
	return page.evaluate((sel) => {
		return [...document.querySelectorAll<HTMLElement>(sel)].map((el) => {
			const r = document.createRange();
			r.selectNodeContents(el);
			return new Set([...r.getClientRects()].map((c) => Math.round(c.top)))
				.size;
		});
	}, selector);
}

/** Alto del area clicable de un enlace: se recorre hacia arriba y abajo con elementFromPoint. */
async function areaTactil(page: Page, selector: string, nth = 0) {
	const loc = page.locator(selector).nth(nth);
	await loc.scrollIntoViewIfNeeded();
	return loc.evaluate((el) => {
		const r = el.getBoundingClientRect();
		const x = r.left + Math.min(r.width / 2, 40);
		const pega = (y: number) => {
			const t = document.elementFromPoint(x, y);
			return !!t && (el === t || el.contains(t));
		};
		const cy = r.top + r.height / 2;
		let arriba = 0;
		while (arriba < 40 && cy - arriba - 1 > 0 && pega(cy - arriba - 1))
			arriba++;
		let abajo = 0;
		while (abajo < 40 && cy + abajo + 1 < innerHeight && pega(cy + abajo + 1))
			abajo++;
		return { alto: arriba + abajo + 1, caja: r.height };
	});
}

test.describe("tipografia tablas y llaves (390)", () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test("Archivo conserva el eje wdth en el build y condensa de verdad", async ({
		page,
	}) => {
		await page.goto("/es/tablas/anual");
		await page.evaluate(() => document.fonts.ready);
		// 1) La @font-face del build declara el rango de ancho 62%-125%.
		const rangos = await page.evaluate(() => {
			const out: string[] = [];
			for (const sh of document.styleSheets) {
				let rules: CSSRuleList;
				try {
					rules = sh.cssRules;
				} catch {
					continue;
				}
				for (const r of rules) {
					if (
						r instanceof CSSFontFaceRule &&
						/archivo/i.test(r.style.getPropertyValue("font-family")) &&
						!/fallback/i.test(r.style.getPropertyValue("font-family"))
					)
						out.push(r.style.getPropertyValue("font-stretch"));
				}
			}
			return out;
		});
		expect(rangos.length).toBeGreaterThan(0);
		for (const r of rangos) expect(r.replace(/\s+/g, " ")).toBe("62% 125%");
		// 2) El estilo computado de los nombres es 88% y 14px.
		const cs = await page
			.locator(".team-name")
			.first()
			.evaluate((e) => {
				const c = getComputedStyle(e);
				return { stretch: c.fontStretch, fs: c.fontSize };
			});
		expect(cs).toEqual({ stretch: "88%", fs: "14px" });
		// 3) Un nombre largo medido con y sin font-stretch: el eje se aplica de verdad.
		const w = await page.evaluate(() => {
			const base = document.querySelector(".team-name") as HTMLElement;
			const medir = (stretch: string) => {
				const s = document.createElement("span");
				s.textContent = "Estudiantes de La Plata Gimnasia y Esgrima";
				s.style.cssText = `position:absolute;white-space:nowrap;visibility:hidden;font:${getComputedStyle(base).font};font-stretch:${stretch};font-size:14px;font-weight:600`;
				document.body.append(s);
				const ancho = s.getBoundingClientRect().width;
				s.remove();
				return ancho;
			};
			return { normal: medir("100%"), condensado: medir("88%") };
		});
		expect(w.condensado).toBeLessThan(w.normal * 0.95);
	});

	test("los 30 nombres de equipo no ganan lineas en tablas ni llaves a 360", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 360, height: 800 });
		// Tabla: se clonan filas con los 30 nombres (el seed solo tiene 6 en tabla).
		await page.goto("/es/tablas/anual", { waitUntil: "networkidle" });
		await page.evaluate((nombres) => {
			const tbody = document.querySelector(".data-table tbody");
			const modelo = tbody?.querySelector("tr");
			if (!tbody || !modelo) throw new Error("sin filas");
			for (const n of nombres) {
				const tr = modelo.cloneNode(true) as HTMLElement;
				const el = tr.querySelector(".team-name");
				if (el) el.textContent = n;
				tr.dataset.probe = "1";
				tbody.append(tr);
			}
		}, NOMBRES);
		const sel = 'tr[data-probe="1"] .team-name';
		const nuevo = await lineasDe(page, sel);
		await page.addStyleTag({ content: CSS_ANTES });
		const viejo = await lineasDe(page, sel);
		expect(nuevo).toHaveLength(30);
		const peor = nuevo
			.map((n, i) => ({ n, v: viejo[i], nombre: NOMBRES[i] }))
			.filter((x) => x.n > x.v);
		expect(peor).toEqual([]);

		// Llaves: se clonan cruces con los 30 nombres.
		await page.goto("/es/llaves/apertura", { waitUntil: "networkidle" });
		await page.evaluate((nombres) => {
			const modelo = document.querySelector(".tie-team");
			const ul = modelo?.parentElement;
			if (!modelo || !ul) throw new Error("sin cruces");
			for (const n of nombres) {
				const li = modelo.cloneNode(true) as HTMLElement;
				const el = li.querySelector(".tie-name-text");
				if (el) el.textContent = n;
				li.dataset.probe = "1";
				ul.append(li);
			}
		}, NOMBRES);
		const selT = '.tie-team[data-probe="1"] .tie-name-text';
		const nuevoT = await lineasDe(page, selT);
		expect(nuevoT).toHaveLength(30);
		await page.addStyleTag({ content: CSS_ANTES });
		const viejoT = await lineasDe(page, selT);
		const peorT = nuevoT
			.map((n, i) => ({ n, v: viejoT[i], nombre: NOMBRES[i] }))
			.filter((x) => x.n > x.v);
		expect(peorT).toEqual([]);
	});

	test("los puntos van en Anton 18px y las filas no crecen mas de 2px", async ({
		page,
	}) => {
		await page.goto("/es/tablas/anual");
		await page.evaluate(() => document.fonts.ready);
		const pts = await page
			.locator("td.font-bold.num")
			.first()
			.evaluate((e) => {
				const c = getComputedStyle(e);
				return {
					fam: c.fontFamily.split(",")[0].replace(/["']/g, "").trim(),
					fw: c.fontWeight,
					fs: c.fontSize,
					ls: c.letterSpacing,
				};
			});
		expect(pts.fam).toMatch(/anton/i);
		expect(pts.fw).toBe("400");
		expect(pts.fs).toBe("18px");
		expect(Number.parseFloat(pts.ls)).toBeCloseTo(0.18, 1);
		const alto = () =>
			page.evaluate(() =>
				[...document.querySelectorAll(".data-table tbody tr")].map(
					(r) => r.getBoundingClientRect().height,
				),
			);
		const despues = await alto();
		await page.addStyleTag({ content: CSS_ANTES });
		const antes = await alto();
		expect(despues.length).toBeGreaterThan(0);
		despues.forEach((h, i) => {
			expect(h - antes[i]).toBeLessThanOrEqual(2);
		});
	});

	test("zonas tactiles de 44px en los enlaces principales", async ({
		page,
	}) => {
		// Tabla: el area extra es un ::after, la fila no crece.
		await page.goto("/es/tablas/anual");
		for (const i of [0, 1, 2]) {
			const a = await areaTactil(page, ".data-table a.team-link", i);
			expect(a.alto).toBeGreaterThanOrEqual(44);
		}
		// Llaves.
		await page.goto("/es/llaves/apertura");
		for (const i of [0, 1]) {
			const a = await areaTactil(page, "a.tie-link", i);
			expect(a.alto).toBeGreaterThanOrEqual(44);
		}
		// Inicio: enlaces de seccion y del pie.
		await page.goto("/es");
		for (const nombre of ["Ver tablas completas", "Ver fixture"]) {
			const a = await areaTactil(page, `a:has-text("${nombre}")`);
			expect(a.alto).toBeGreaterThanOrEqual(44);
		}
		const pie = await areaTactil(page, "footer a.site-footer-link");
		expect(pie.alto).toBeGreaterThanOrEqual(44);
		// Ficha: enlaces de equipo de las filas de partido.
		await page.goto(`/es/equipos/${EQUIPOS[0].slug}`);
		const n = await page.locator(".match-home > a").count();
		expect(n).toBeGreaterThan(0);
		for (const sel of [".match-home > a", ".match-away > a"]) {
			const a = await areaTactil(page, sel, 0);
			expect(a.alto).toBeGreaterThanOrEqual(44);
		}
		// "Promedios" del panel Mas.
		await page.goto("/es/tablas");
		const nav = page.getByRole("navigation", { name: "Principal" });
		await nav.getByRole("button", { name: "Más", exact: true }).click();
		const prom = page.getByRole("link", { name: "Promedios" }).last();
		await expect(prom).toBeVisible();
		const h = await prom.evaluate((e) => e.getBoundingClientRect().height);
		expect(h).toBeGreaterThanOrEqual(44);
	});

	test("jerarquia: hora oblicua, item activo en 800 y etiquetas en 13px", async ({
		page,
	}) => {
		await page.goto("/es");
		const hora = await page
			.locator(".mcard-time")
			.first()
			.evaluate((e) => {
				const c = getComputedStyle(e);
				return { t: c.transform, fs: c.fontSize, syn: c.fontSynthesis };
			});
		// skewX(-10deg): matrix(1, 0, tan(-10deg), 1, 0, 0) -> c != 0.
		const m = hora.t.match(/matrix\(([^)]+)\)/);
		expect(m).not.toBeNull();
		const c = Number.parseFloat((m?.[1] ?? "").split(",")[2]);
		expect(c).toBeLessThan(-0.1);
		expect(hora.fs).toBe("15px");
		const activo = page.locator('.bnav-item[aria-current="page"]');
		expect(await activo.evaluate((e) => getComputedStyle(e).fontWeight)).toBe(
			"800",
		);
		await page.goto("/es/tablas/apertura/zona-a");
		const pill = page.locator(".pill-link").first();
		expect(await pill.evaluate((e) => getComputedStyle(e).fontSize)).toBe(
			"13px",
		);
		expect(
			await page
				.locator(".cutline-label")
				.first()
				.evaluate((e) => getComputedStyle(e).fontSize),
		).toBe("13px");
	});
});
