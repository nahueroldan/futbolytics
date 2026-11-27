import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { RUTAS } from "./datos";

const TEMAS = ["light", "dark"] as const;
const ANCHOS = [390, 1280] as const;

/**
 * Violaciones reales conocidas que no se arreglan con un cambio chico: nombre
 * de ruta -> reglas de axe desactivadas, cada una con su motivo. Sacar la
 * entrada cuando se arregle.
 */
const LABEL_IN_NAME = {
	regla: "label-content-name-mismatch",
	motivo:
		"WCAG 2.5.3: el aria-label de las tarjetas de partido (.mcard: 'A vs B, sabado, 10 de enero, 15:00') no contiene el texto visible ('Sab, 10 ene 15:00hs Fecha 3'). Arreglarlo implica redisenar el nombre accesible de MatchCard.",
};
const LABEL_IN_NAME_FILTRO = {
	regla: "label-content-name-mismatch",
	motivo:
		"WCAG 2.5.3: en los botones de filtro (.ibtn con contador) el texto visible es solo el contador y el aria-label es 'Todos (1)'. Requiere decidir el nombre accesible de IconButton con count.",
};
const CONOCIDAS: Record<string, { regla: string; motivo: string }[]> = {
	home: [LABEL_IN_NAME],
	fixture: [LABEL_IN_NAME, LABEL_IN_NAME_FILTRO],
	"fixture-dia": [LABEL_IN_NAME],
	equipo: [LABEL_IN_NAME],
};

for (const { nombre, ruta } of RUTAS) {
	for (const tema of TEMAS) {
		for (const ancho of ANCHOS) {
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
