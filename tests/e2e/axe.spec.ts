import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { RUTAS } from "./datos";

const TEMAS = ["light", "dark"] as const;
const ANCHOS = [360, 390, 1280] as const;

/**
 * Violaciones reales conocidas que no se arreglan con un cambio chico: nombre
 * de ruta -> reglas de axe desactivadas, cada una con su motivo. Hoy no hay;
 * agregar la entrada con su motivo y sacarla cuando se arregle.
 */
const CONOCIDAS: Record<string, { regla: string; motivo: string }[]> = {};

async function auditar(
	page: Page,
	nombre: string,
	ruta: string,
	tema: (typeof TEMAS)[number],
	ancho: number,
	/** Abre un grupo del plantel y un jugador (en movil) y una seccion colapsada (en escritorio). */
	abrir = false,
) {
	await page.setViewportSize({ width: ancho, height: 900 });
	// Sin animaciones: las entradas con fade (page-enter, stagger) y el
	// crossfade de tema dejan colores intermedios y axe reporta falsos
	// positivos de contraste.
	await page.emulateMedia({ reducedMotion: "reduce" });
	// El tema se fija antes de que cargue la pagina (como hace el usuario).
	await page.addInitScript((t) => {
		try {
			localStorage.setItem("futbolytics:theme", t);
		} catch {}
	}, tema);
	await page.goto(ruta);
	await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
	await expect(page.locator("h1").first()).toBeAttached();

	if (abrir) {
		// Una carta de la cancha dada vuelta: el dorso tambien debe pasar axe.
		const carta = page.locator(".pitch-players .pc").first();
		if (await carta.count()) {
			await carta.click();
			await expect(carta).toHaveAttribute("aria-pressed", "true");
		}
		// Escritorio: una seccion del plantel colapsada (la cabecera con su chevron tambien pasa axe).
		const seccion = page.locator(".sq-sec > summary:visible").nth(1);
		if (await seccion.count()) await seccion.click();
		const resumen = page.locator(".sq-group > summary:visible").nth(1);
		if (await resumen.count()) {
			const grupo = page.locator(".sq-group").nth(1);
			if ((await grupo.getAttribute("open")) === null) await resumen.click();
			const fila = grupo.locator(".prow-sum").first();
			await fila.click();
			await expect(grupo.locator(".prow-detail").first()).toBeVisible();
		}
	}

	const reglas = (CONOCIDAS[nombre] ?? []).map((c) => c.regla);
	const { violations } = await new AxeBuilder({ page })
		.disableRules(reglas)
		.analyze();
	const graves = violations.filter(
		(v) => v.impact === "serious" || v.impact === "critical",
	);
	// Se listan todas (con sus nodos) para que el error sea accionable.
	expect(
		graves.map((v) => ({
			regla: v.id,
			impacto: v.impact,
			nodos: v.nodes.map((n) => n.target.join(" ")),
		})),
	).toEqual([]);
}

for (const { nombre, ruta } of RUTAS) {
	for (const tema of TEMAS) {
		for (const ancho of ANCHOS) {
			test(`axe: ${nombre} en tema ${tema} a ${ancho}px`, async ({ page }) => {
				await auditar(page, nombre, ruta, tema, ancho);
			});
		}
	}
}

// Fichas de equipo con un grupo del plantel y un jugador desplegados.
for (const { nombre, ruta } of RUTAS.filter((r) =>
	r.nombre.startsWith("equipo"),
)) {
	for (const tema of TEMAS) {
		for (const ancho of ANCHOS) {
			test(`axe: ${nombre} con grupo y jugador abiertos en tema ${tema} a ${ancho}px`, async ({
				page,
			}) => {
				await auditar(page, nombre, ruta, tema, ancho, true);
			});
		}
	}
}
