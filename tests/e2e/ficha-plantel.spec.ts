import { expect, test } from "@playwright/test";
import { contrastRatio, parseHex } from "../../lib/contrast";
import { getTeamColors } from "../../lib/teams";
import { EQUIPOS } from "./datos";

const BOCA = `/es/equipos/${EQUIPOS[0].slug}`;
const LANUS = `/es/equipos/${EQUIPOS[3].slug}`;
const VACIO = `/es/equipos/${EQUIPOS[1].slug}`;

test.describe("ficha: ultima formacion", () => {
	test("muestra rival, resultado, formacion y los 11 titulares en orden de lectura", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const lineup = page.locator(".lineup");
		await expect(lineup).toBeVisible();
		await expect(lineup.locator(".lineup-vs")).toContainText("vs.");
		await expect(lineup.locator(".lineup-formation-value")).toHaveText(
			"4-2-3-1",
		);
		await expect(lineup.locator(".lineup-score")).toHaveAttribute(
			"aria-label",
			/Ganó 2 a 1/,
		);
		const items = lineup.locator(".pitch-players > li");
		await expect(items).toHaveCount(11);
		// Arquero primero, delantero al final; nombre, posicion y dorsal en el aria-label.
		await expect(items.first().locator("button")).toHaveAttribute(
			"aria-label",
			/^1 ARQ Jugador1, Boca Jugador1, Arquero \(ARQ\), dorsal 1, \d+ minutos$/,
		);
		await expect(items.last().locator("button")).toHaveAttribute(
			"aria-label",
			/^11 DC Jugador11, Boca Jugador11, Delantero \(DC\), dorsal 11, 1 gol/,
		);
		// El pibote del 4-2-3-1: mediapunta (MCO) con gol.
		await expect(
			lineup.getByRole("button", { name: /MCO\), dorsal 9, 1 gol/ }),
		).toBeVisible();
		// Suplentes que entraron, con minuto.
		await expect(lineup.locator(".lineup-sub")).toHaveCount(2);
		await expect(lineup.locator(".lineup-sub").first()).toContainText("min 55");
		// Sin fotos: ninguna imagen de jugador en la cancha.
		await expect(lineup.locator(".pitch .pavatar img")).toHaveCount(0);
	});

	test("3-5-2: cinco en la fila del medio y dos arriba", async ({ page }) => {
		await page.goto(LANUS);
		const lineup = page.locator(".lineup");
		await expect(lineup.locator(".lineup-formation-value")).toHaveText("3-5-2");
		const ys = await lineup
			.locator(".pitch-players > li")
			.evaluateAll((els) =>
				els.map((e) => Math.round(e.getBoundingClientRect().top)),
			);
		const filas = [...new Set(ys)].length;
		expect(filas).toBe(4); // arquero + 3 filas
	});

	for (const ancho of [360, 390]) {
		test(`3-5-2 a ${ancho}px: las etiquetas de la fila de 5 no se tocan`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: ancho, height: 800 });
			await page.goto(LANUS);
			const cajas = await page
				.locator(".pitch-players > li .pc")
				.evaluateAll((els) =>
					els.map((e) => {
						const r = e.querySelector(".pc-tilt")?.getBoundingClientRect();
						const c = e.querySelector(".pc-edge")?.getBoundingClientRect();
						if (!r || !c) throw new Error("carta sin tilt o canto");
						return {
							top: Math.round(e.getBoundingClientRect().top),
							left: Math.min(r.left, c.left),
							right: Math.max(r.right, c.right),
						};
					}),
				);
			const filas = new Map<number, { left: number; right: number }[]>();
			for (const c of cajas) {
				const f = filas.get(c.top) ?? [];
				f.push(c);
				filas.set(c.top, f);
			}
			const cinco = [...filas.values()].find((f) => f.length === 5);
			expect(cinco).toBeDefined();
			const orden = [...(cinco ?? [])].sort((a, b) => a.left - b.left);
			for (let i = 1; i < orden.length; i++)
				expect(orden[i].left).toBeGreaterThanOrEqual(orden[i - 1].right + 2);
			// Y la cancha no se desborda ni tapa el borde.
			const pitch = await page.locator(".pitch").boundingBox();
			expect(orden[0].left).toBeGreaterThanOrEqual(pitch?.x ?? 0);
			expect(orden[4].right).toBeLessThanOrEqual(
				(pitch?.x ?? 0) + (pitch?.width ?? 0),
			);
		});
	}

	test("carta: el frente es limpio (dorsal, posicion, apellido; sin avatar) y el resto va en el dorso", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const cartas = page.locator(".pitch-players > li .pc");
		await expect(cartas).toHaveCount(11);
		const ultima = cartas.last();
		const frente = ultima.locator(".pc-front");
		await expect(frente.locator(".pc-num")).toHaveText("11");
		await expect(frente.locator(".pc-pos")).toHaveText("DC");
		await expect(frente.locator(".pavatar")).toHaveCount(0);
		await expect(frente.locator(".pc-name")).not.toBeEmpty();
		// Nada de stats, escudo ni tarjetas en el frente.
		await expect(frente.locator(".pc-stat, .pc-crest, .mstats")).toHaveCount(0);
		const dorso = ultima.locator(".pc-back");
		await expect(dorso.locator(".pc-full")).toHaveText("Boca Jugador11");
		// Goles, asistencias y minutos: nada de ratings inventados.
		await expect(dorso.locator(".pc-stat")).toHaveCount(2);
		await expect(dorso.locator(".pc-stat-l")).toHaveText(["G", "A"]);
		await expect(dorso.locator(".pc-stat-v").first()).toHaveText("1");
		await expect(dorso.locator(".pc-min")).toHaveText(/^\d+'$/);
		await expect(dorso.locator(".pc-crest")).toHaveCount(1);
		// El contenido visual es decorativo: el nombre accesible lo lleva el boton.
		await expect(ultima).toHaveAttribute("aria-pressed", "false");
		await expect(ultima.locator(".pc-tilt")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
	});

	test("voltear: click y teclado, una sola carta a la vez; afuera y Escape la devuelven", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const cartas = page.locator(".pitch-players .pc");
		const a = cartas.nth(0);
		const b = cartas.nth(1);
		await a.click();
		await expect(a).toHaveAttribute("aria-pressed", "true");
		await expect(a.locator(".pc-back")).toHaveCSS("visibility", "visible");
		await expect(a.locator(".pc-front")).toHaveCSS("visibility", "hidden");
		// Otra carta: la primera vuelve al frente.
		await b.click();
		await expect(b).toHaveAttribute("aria-pressed", "true");
		await expect(a).toHaveAttribute("aria-pressed", "false");
		await expect(a.locator(".pc-front")).toHaveCSS("visibility", "visible");
		// Tocar afuera.
		await page.locator(".lineup-head").click();
		await expect(b).toHaveAttribute("aria-pressed", "false");
		// Teclado: Enter y Espacio alternan; Escape devuelve.
		await b.focus();
		await page.keyboard.press("Enter");
		await expect(b).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("Space");
		await expect(b).toHaveAttribute("aria-pressed", "false");
		await page.keyboard.press("Enter");
		await expect(b).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("Escape");
		await expect(b).toHaveAttribute("aria-pressed", "false");
		// El nombre accesible no cambia al voltear (ya incluye lo del dorso).
		await expect(b).toHaveAttribute("aria-label", /dorsal \d+/);
	});

	test("voltear: un giro de ~0.4s en Y con el patron del repo (backface + visibility)", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const carta = page.locator(".pitch-players .pc").first();
		const inner = carta.locator(".pc-inner");
		await expect(inner).toHaveCSS("transition-duration", "0.4s");
		await carta.click();
		await expect(inner).toHaveCSS("transform", /^matrix3d\(-1,/);
		await expect(carta.locator(".pc-face").first()).toHaveCSS(
			"backface-visibility",
			"hidden",
		);
	});

	test("reduced-motion: el volteo es instantaneo, sin giro ni transicion", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto(BOCA);
		const carta = page.locator(".pitch-players .pc").first();
		await carta.click();
		await expect(carta).toHaveAttribute("aria-pressed", "true");
		const inner = carta.locator(".pc-inner");
		await expect(inner).toHaveCSS("transform", "none");
		await expect(inner).toHaveCSS("transition-duration", "0s");
		await expect(carta.locator(".pc-back")).toHaveCSS("visibility", "visible");
		await expect(carta.locator(".pc-front")).toHaveCSS("visibility", "hidden");
	});

	test("profundidad: tilt 3D hacia atras, canto y sombra proyectada", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const carta = page.locator(".pitch-players .pc").first();
		await expect(carta).toHaveCSS("perspective", /px$/);
		await expect(carta.locator(".pc-tilt")).toHaveCSS(
			"transform",
			/^matrix3d\(/,
		);
		await expect(carta.locator(".pc-edge")).toHaveCSS(
			"transform",
			/^matrix3d\(/,
		);
		await expect(page.locator(".pitch-players .pp").first()).toHaveCSS(
			"filter",
			/drop-shadow/,
		);
	});

	test("camiseta: cuerpo plano del color principal con tinta AA y marco con el diseno del club (frente y dorso)", async ({
		page,
	}) => {
		const { colors, pattern } = getTeamColors(EQUIPOS[0].slug);
		const rgb = (hex: string) => {
			const n = Number.parseInt(hex.slice(1), 16);
			return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
		};
		await page.goto(BOCA);
		const carta = page.locator(".pitch-players .pc").first();
		for (const cara of [".pc-front", ".pc-back"]) {
			const marco = await carta
				.locator(cara)
				.evaluate((e) => getComputedStyle(e).backgroundImage);
			expect(marco).toContain(rgb(colors[0]));
			// Estilo plano: con diseno de bandas los cortes son duros (cada color con porcentajes).
			if (pattern !== "solid") {
				expect(marco).toContain(rgb(colors[1]));
				expect(marco).toMatch(/\d+(\.\d+)?%/);
			}
			// Todo el texto va sobre un cuerpo plano del color principal.
			const cuerpo = await carta
				.locator(`${cara} .pc-body`)
				.evaluate((e) => getComputedStyle(e).backgroundColor);
			expect(cuerpo).toBe(rgb(colors[0]));
		}
		const tinta = await carta
			.locator(".pc-front")
			.evaluate((e) => getComputedStyle(e).color);
		expect(["rgb(255, 255, 255)", "rgb(0, 0, 0)"]).toContain(tinta);
		const [r, g, b] = tinta.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
		const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
		expect(
			contrastRatio(parseHex(hex), parseHex(colors[0])),
		).toBeGreaterThanOrEqual(4.5);
	});

	test("apellidos largos: sin cortes feos (condensan en vez de partir la palabra)", async ({
		page,
	}) => {
		await page.goto(BOCA);
		const nombres = await page
			.locator(".pitch-players .pc-name")
			.evaluateAll((els) =>
				els.map((e) => ({
					t: e.textContent,
					corta: e.scrollHeight > e.clientHeight + 1,
					stretch: getComputedStyle(e).fontStretch,
				})),
			);
		expect(nombres).toHaveLength(11);
		for (const n of nombres) expect(n.corta, n.t ?? "").toBe(false);
	});

	test("movil 390: cartas legibles y con area tactil de al menos 44px", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(BOCA);
		const cajas = await page.locator(".pitch-players .pc").evaluateAll((els) =>
			els.map((e) => {
				const r = e.getBoundingClientRect();
				return { w: r.width, h: r.height };
			}),
		);
		expect(cajas).toHaveLength(11);
		for (const c of cajas) {
			expect(c.w).toBeGreaterThanOrEqual(44);
			expect(c.h).toBeGreaterThanOrEqual(44);
		}
		// Texto del frente: nada baja de 12px.
		const chicos = await page
			.locator(".pitch-players .pc-front *")
			.evaluateAll(
				(els) =>
					els.filter(
						(e) => Number.parseFloat(getComputedStyle(e).fontSize) < 12,
					).length,
			);
		expect(chicos).toBe(0);
	});

	for (const vista of [
		{ nombre: "390", ancho: 390, alto: 844, maxAlto: 700 },
		{ nombre: "1440", ancho: 1440, alto: 900, maxAlto: 800 },
	]) {
		for (const [nombre, ruta] of [
			["4-2-3-1", BOCA],
			["3-5-2", LANUS],
		] as const) {
			test(`perspectiva a ${vista.nombre}px (${nombre}): trapecio, cartas lejanas mas chicas, sin solaparse`, async ({
				page,
			}) => {
				await page.setViewportSize({ width: vista.ancho, height: vista.alto });
				await page.goto(ruta);
				const cajas = await page
					.locator(".pitch-players > li .pc")
					.evaluateAll((els) =>
						els.map((e) => {
							// Caja de la carta ya inclinada (tilt 3D) y con su canto.
							const r = e.querySelector(".pc-tilt")?.getBoundingClientRect();
							const c = e.querySelector(".pc-edge")?.getBoundingClientRect();
							if (!r || !c) throw new Error("carta sin tilt o canto");
							const l = Math.min(r.left, c.left);
							const rr = Math.max(r.right, c.right);
							return {
								l,
								r: rr,
								t: Math.min(r.top, c.top),
								b: Math.max(r.bottom, c.bottom),
								w: rr - l,
							};
						}),
					);
				expect(cajas).toHaveLength(11);
				for (let i = 0; i < cajas.length; i++)
					for (let j = i + 1; j < cajas.length; j++) {
						const a = cajas[i];
						const b = cajas[j];
						const solapa =
							a.l < b.r - 0.5 &&
							b.l < a.r - 0.5 &&
							a.t < b.b - 0.5 &&
							b.t < a.b - 0.5;
						expect(solapa, `cartas ${i} y ${j}`).toBe(false);
					}
				// Arquero (abajo) vs la carta mas alta: la lejana es mas chica.
				const arriba = cajas.reduce((m, c) => (c.t < m.t ? c : m));
				expect(arriba.w).toBeLessThan(cajas[0].w - 2);
				// Trapecio: la primera franja de cesped es mas angosta que la ultima.
				const franjas = await page
					.locator(".pitch-svg polygon[class^='pitch-band']")
					.evaluateAll((els) =>
						els.map((e) => e.getBoundingClientRect().width),
					);
				expect(franjas.length).toBeGreaterThanOrEqual(8);
				expect(franjas[0]).toBeLessThan(franjas[franjas.length - 1] * 0.75);
				const pitch = await page.locator(".pitch").boundingBox();
				expect(pitch?.height ?? 9999).toBeLessThanOrEqual(vista.maxAlto);
				for (const c of cajas) {
					expect(c.l).toBeGreaterThanOrEqual(pitch?.x ?? 0);
					expect(c.r).toBeLessThanOrEqual(
						(pitch?.x ?? 0) + (pitch?.width ?? 0),
					);
				}
			});
		}
	}

	test("reduced-motion: la formacion no anima nada", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto(BOCA);
		const anim = await page.locator(".lineup *").evaluateAll(
			(els) =>
				els.filter((e) => {
					const cs = getComputedStyle(e);
					return cs.animationName !== "none" || cs.transitionDuration !== "0s";
				}).length,
		);
		expect(anim).toBe(0);
	});

	test("sin alineacion: estado vacio claro (es y en)", async ({ page }) => {
		await page.goto(VACIO);
		await expect(page.getByText("Todavía no hay alineaciones")).toBeVisible();
		await expect(page.locator(".lineup")).toHaveCount(0);
		await page.goto(VACIO.replace("/es/", "/en/"));
		await expect(page.getByText("No line-ups yet")).toBeVisible();
	});

	test("ingles: encabezados traducidos", async ({ page }) => {
		await page.goto(BOCA.replace("/es/", "/en/"));
		await expect(
			page.getByRole("heading", { name: "Last line-up" }),
		).toBeVisible();
		await expect(
			page.locator(".pitch-players > li > button").first(),
		).toHaveAttribute("aria-label", /Goalkeeper \(GK\), shirt 1/);
	});

	test("no hay scroll horizontal a 360px", async ({ page }) => {
		await page.setViewportSize({ width: 360, height: 800 });
		await page.goto(BOCA);
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth,
		);
		expect(over).toBe(false);
	});
});

test.describe("ficha: distribucion en escritorio", () => {
	test("1440: formacion en columna lateral de 24rem, a la derecha de Rendimiento y partidos", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(BOCA);
		const lineup = await page.locator(".lineup").boundingBox();
		const rend = await page.locator("#rend").boundingBox();
		const ult = await page.locator("#ult").boundingBox();
		const plantel = await page.locator("#plantel").boundingBox();
		expect(Math.round(lineup?.width ?? 0)).toBe(384);
		expect(lineup?.x ?? 0).toBeGreaterThan((rend?.x ?? 0) + (rend?.width ?? 0));
		// Rendimiento y partidos apilados a la izquierda; el plantel va debajo, a ancho completo.
		expect((ult?.y ?? 0) > (rend?.y ?? 0)).toBe(true);
		expect(plantel?.y ?? 0).toBeGreaterThan(
			(lineup?.y ?? 0) + (lineup?.height ?? 0),
		);
		expect(lineup?.height ?? 9999).toBeLessThanOrEqual(800);
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth,
		);
		expect(over).toBe(false);
	});

	test("1440: cabecera compacta (franja baja) con titulo y favorito juntos", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(BOCA);
		const hero = await page.locator(".page-hero").boundingBox();
		expect(hero?.height ?? 9999).toBeLessThanOrEqual(200);
		const h1 = await page.locator(".page-hero h1").boundingBox();
		const fav = await page.locator(".page-hero .phc-actions").boundingBox();
		// Misma fila: el favorito ya no va en una fila propia.
		expect(Math.abs((fav?.y ?? 0) - (h1?.y ?? 0))).toBeLessThan(
			h1?.height ?? 0,
		);
	});

	test("390: el orden de siempre (encabezado, rendimiento, partidos, formacion, plantel) apilado", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(BOCA);
		const ys = await Promise.all(
			["#rend", "#ult", "#formacion", "#plantel"].map(async (s) =>
				Math.round((await page.locator(s).boundingBox())?.y ?? -1),
			),
		);
		expect(ys).toEqual([...ys].sort((a, b) => a - b));
		const lineup = await page.locator(".lineup").boundingBox();
		expect(lineup?.width ?? 0).toBeLessThanOrEqual(390);
	});
});

test.describe("ficha: plantel", () => {
	test("escritorio: una tabla por posicion con stats y guion si no hay", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		for (const g of ["Arqueros", "Defensores", "Mediocampistas", "Delanteros"])
			await expect(
				squad.getByRole("heading", { name: new RegExp(g) }),
			).toBeVisible();
		const tablas = squad.getByRole("table");
		await expect(tablas).toHaveCount(4);
		// Jugador10: 2 partidos, 2 titular, 145 min, 1 gol, 1 roja.
		const fila = squad.getByRole("row", { name: /Boca Jugador10/ }).first();
		await expect(fila).toContainText("145");
		// Jugador16 nunca jugo: guiones.
		const sin = squad.getByRole("row", { name: /Boca Jugador16/ }).first();
		await expect(sin.getByText("Sin datos").first()).toBeAttached();
		// No se muestra nacionalidad.
		await expect(squad).not.toContainText(/nacionalidad|nationality/i);
		// La version movil no esta visible.
		// La version movil (grupos plegables) no esta visible.
		await expect(squad.locator(".sq-group").first()).toBeHidden();
	});

	test("movil: grupos plegados por defecto, sin tabla ni scroll horizontal", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		await expect(squad.getByRole("table")).toHaveCount(0);
		const grupos = squad.locator(".sq-group");
		await expect(grupos).toHaveCount(4);
		// 16 jugadores (> 12): todos los grupos plegados, filas fuera de la vista.
		await expect(squad.locator(".sq-group[open]")).toHaveCount(0);
		await expect(squad.locator(".prow-sum:visible")).toHaveCount(0);
		await expect(grupos.nth(1).locator(":scope > summary")).toContainText(
			"Defensores",
		);
		await expect(grupos.nth(1).locator(":scope > summary")).toContainText(
			/5 jugadores · \d+ goles?/,
		);
		const box = await grupos.nth(1).locator(":scope > summary").boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth,
		);
		expect(over).toBe(false);
	});

	test("movil: abrir un grupo muestra filas compactas y cada fila abre su detalle", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		const defensores = squad.locator(".sq-group").nth(1);
		await defensores.locator(":scope > summary").click();
		await expect(defensores).toHaveAttribute("open", "");
		const filas = defensores.locator(".prow-sum");
		await expect(filas).toHaveCount(5);
		await expect(filas.first()).toBeVisible();
		// Fila compacta: 56 a 64 px (hasta 76 si el nombre da dos lineas), objetivo >= 44.
		const alto = (await filas.first().boundingBox())?.height ?? 0;
		expect(alto).toBeGreaterThanOrEqual(56);
		expect(alto).toBeLessThanOrEqual(76);
		// Stats clave visibles en la fila: PJ, MIN, G, A.
		await expect(filas.first()).toContainText("Boca Jugador2");
		await expect(filas.first().locator(".prow-lbl")).toHaveText([
			"PJ",
			"MIN",
			"G",
			"A",
		]);
		await expect(filas.first().locator(".prow-val").nth(1)).toHaveText("180");
		// El detalle (TIT, TA, TR, REM, ARC, FAL, edad, altura, peso) esta cerrado.
		const detalle = defensores.locator(".prow-detail").first();
		await expect(detalle).toBeHidden();
		await filas.first().click();
		await expect(detalle).toBeVisible();
		await expect(detalle).toContainText("años");
		await expect(detalle).toContainText("1,71 m");
		await expect(detalle).toContainText("68 kg");
		await expect(detalle.locator("dt").filter({ visible: true })).toHaveText([
			/^TIT/,
			/^TA/,
			/^TR/,
			/^REM/,
			/^ARC/,
			/^FAL/,
		]);
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth,
		);
		expect(over).toBe(false);
	});

	test("movil: arqueros muestran PJ, MIN y ATA en la fila", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		const arqueros = squad.locator(".sq-group").first();
		await arqueros.locator(":scope > summary").click();
		await expect(
			arqueros.locator(".prow-sum").first().locator(".prow-lbl"),
		).toHaveText(["PJ", "MIN", "ATA"]);
	});

	test("movil: teclado abre y cierra, el foco no se pierde y lo plegado no se enfoca", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const squad = page.locator("#plantel").locator("..");
		const grupo = squad.locator(".sq-group").nth(1);
		const resumen = grupo.locator(":scope > summary");
		await resumen.focus();
		// Plegado: Tab no entra a las filas (sale al siguiente grupo).
		await page.keyboard.press("Tab");
		expect(
			await page.evaluate(() => !!document.activeElement?.closest(".sq-rows")),
		).toBe(false);
		await resumen.focus();
		await page.keyboard.press("Enter");
		await expect(grupo).toHaveAttribute("open", "");
		await expect(resumen).toBeFocused();
		await expect.poll(() => squad.ariaSnapshot()).toContain("Boca Jugador2");
		// Abierto: Tab llega a la primera fila; Espacio abre su detalle.
		await page.keyboard.press("Tab");
		const fila = grupo.locator(".prow-sum").first();
		await expect(fila).toBeFocused();
		await page.keyboard.press("Space");
		await expect(grupo.locator(".prow").first()).toHaveAttribute("open", "");
		await expect(fila).toBeFocused();
		await page.keyboard.press("Space");
		await expect(grupo.locator(".prow").first()).not.toHaveAttribute(
			"open",
			"",
		);
		// Cerrar el grupo con Espacio desde su encabezado.
		await resumen.focus();
		await page.keyboard.press("Space");
		await expect(grupo).not.toHaveAttribute("open", "");
		await expect(resumen).toBeFocused();
		// Plegado: las filas no estan en el arbol de accesibilidad.
		await expect
			.poll(() => squad.ariaSnapshot())
			.not.toContain("Boca Jugador2");
	});

	test("movil: con 12 jugadores o menos los grupos arrancan abiertos", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(`/es/equipos/${EQUIPOS[4].slug}`);
		const squad = page.locator("#plantel").locator("..");
		await expect(squad.locator(".sq-group")).toHaveCount(4);
		await expect(squad.locator(".sq-group[open]")).toHaveCount(4);
		await expect(squad.locator(".prow-sum").first()).toBeVisible();
	});

	for (const ancho of [360, 390]) {
		test(`movil ${ancho}px: ficha de 47 jugadores plegada mide menos de 4000px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: ancho, height: 800 });
			await page.goto(`/es/equipos/${EQUIPOS[2].slug}`);
			const squad = page.locator("#plantel").locator("..");
			await expect(squad.locator(".prow-li")).toHaveCount(47);
			await expect(squad.locator(".sq-group[open]")).toHaveCount(0);
			const alto = await page.evaluate(
				() => document.documentElement.scrollHeight,
			);
			expect(alto).toBeLessThan(4000);
			const over = await page.evaluate(
				() =>
					document.documentElement.scrollWidth >
					document.documentElement.clientWidth,
			);
			expect(over).toBe(false);
		});
	}

	test("escritorio: el plantel de 47 sigue en tablas", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(`/es/equipos/${EQUIPOS[2].slug}`);
		await expect(
			page.locator("#plantel").locator("..").getByRole("table"),
		).toHaveCount(4);
	});

	test("movil: el boton de informacion abre la leyenda de las stats", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto(BOCA);
		const boton = page.getByRole("button", {
			name: "Cómo se calculan las estadísticas",
		});
		await boton.scrollIntoViewIfNeeded();
		await boton.click();
		const dialogo = page.getByRole("dialog");
		await expect(dialogo).toContainText("alineaciones");
		await expect(dialogo).toContainText("Partidos jugados");
		await page.keyboard.press("Escape");
		await expect(dialogo).toHaveCount(0);
		await expect(boton).toBeFocused();
	});

	test("equipo sin plantel: mensaje claro", async ({ page }) => {
		await page.goto(VACIO);
		await expect(
			page.getByText("Todavía no cargamos el plantel de este equipo."),
		).toBeVisible();
	});
});
