import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { RUTAS } from "./datos";

const TEMAS = ["light", "dark"] as const;
const ANCHOS = [390, 1280] as const;

/**
 * Violaciones reales conocidas que no se arreglan con un cambio chico: nombre
 * de ruta -> reglas de axe desactivadas, cada una con su motivo. Hoy no hay;
 * agregar la entrada con su motivo y sacarla cuando se arregle.
 */
const CONOCIDAS: Record<string, { regla: string; motivo: string }[]> = {};

for (const { nombre, ruta } of RUTAS) {
	for (const tema of TEMAS) {
		for (const ancho of nombre === "home" ? [360, ...ANCHOS] : ANCHOS) {
			test(`axe: ${nombre} en tema ${tema} a ${ancho}px`, async ({ page }) => {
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
			});
		}
	}
}
