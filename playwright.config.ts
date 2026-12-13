import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3000);
const BASE_URL = `http://localhost:${PORT}`;

/**
 * Base de prueba LOCAL (se migra y se siembra con tests/e2e/seed.ts). Se toma de
 * E2E_DATABASE_URL a proposito y no de DATABASE_URL / .env.local: los tests nunca
 * deben apuntar a Neon por accidente. El default es el servicio postgres del CI.
 */
const E2E_DATABASE_URL =
	process.env.E2E_DATABASE_URL ??
	"postgres://postgres:postgres@localhost:5432/futbolytics_ci?sslmode=disable";

/**
 * Specs "core": lo que no puede romperse nunca (humo, accesibilidad con axe, redirecciones,
 * teclado, navegacion, ajustes, resultados y el carrusel de equipos, cuyo centrado ya se
 * rompio una vez). Corren en cada PR con E2E_SCOPE=core (CI corto). La suite completa
 * (E2E_SCOPE sin definir o "full", el default local) corre cada noche y a mano en
 * .github/workflows/e2e-full.yml, y en PRs que tocan tests/e2e o esta config.
 */
export const CORE_SPECS = [
	"smoke",
	"redirecciones",
	"axe",
	"teclado",
	"resultados",
	"ajustes-pais-competencia",
	"equipos-centrado",
	"equipos",
	"bottom-nav",
	"info-dialog",
].map((name) => new RegExp(`/${name}\\.spec\\.ts$`));

export default defineConfig({
	testDir: "./tests/e2e",
	testMatch: process.env.E2E_SCOPE === "core" ? CORE_SPECS : undefined,
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	workers: process.env.CI ? 1 : undefined,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "html",
	use: {
		baseURL: BASE_URL,
		trace: "on-first-retry",
	},
	// Build de produccion + start: es lo que se despliega y evita el compilado
	// bajo demanda del modo dev, que hace lentos y erraticos los tests.
	webServer: {
		command: "npm run build && npm run start",
		url: BASE_URL,
		reuseExistingServer: !process.env.CI,
		timeout: 300 * 1000,
		env: {
			DATABASE_URL: E2E_DATABASE_URL,
			SITE_URL: process.env.SITE_URL ?? BASE_URL,
			PORT: String(PORT),
		},
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
		},
	],
});
