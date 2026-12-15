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
 * Segundo estado de la base de prueba: temporada terminada con campeones de torneo y de
 * liga (seed con E2E_ESTADO=campeones). El inicio es ISR y se prerenderiza en el build,
 * asi que ese estado necesita su propia base, su propio build (NEXT_DIST_DIR) y su propio
 * servidor: lo usan SOLO tests/e2e/inicio-campeones.spec.ts y tests/e2e/promedios-cerrada.spec.ts
 * (proyecto "campeones"; esta ultima prueba /promedios con la temporada cerrada).
 */
const CAMPEONES_PORT = Number(process.env.E2E_CAMPEONES_PORT ?? 3100);
const CAMPEONES_URL = `http://localhost:${CAMPEONES_PORT}`;
const CAMPEONES_DATABASE_URL =
	process.env.E2E_CAMPEONES_DATABASE_URL ??
	"postgres://postgres:postgres@localhost:5432/futbolytics_e2e_campeones?sslmode=disable";
const CAMPEONES_SPEC = /\/(inicio-campeones|promedios-cerrada)\.spec\.ts$/;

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
	"libertadores",
	"inicio-libertadores",
	"equipos-por-competencia",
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
	webServer: [
		{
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
		// Estado "campeones": otro build (carpeta aparte, no pisa el .next del servidor de arriba).
		{
			command: "npm run build && npm run start",
			url: CAMPEONES_URL,
			reuseExistingServer: !process.env.CI,
			timeout: 300 * 1000,
			env: {
				DATABASE_URL: CAMPEONES_DATABASE_URL,
				SITE_URL: CAMPEONES_URL,
				PORT: String(CAMPEONES_PORT),
				NEXT_DIST_DIR: ".next-campeones",
			},
		},
	],
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
			testIgnore: CAMPEONES_SPEC,
		},
		// El proyecto fija su propio testMatch: corre tambien con E2E_SCOPE=core (protege el
		// pedido del dueno: campeones de torneo antes del campeon anual).
		{
			name: "campeones",
			testMatch: CAMPEONES_SPEC,
			use: { ...devices["Desktop Chrome"], baseURL: CAMPEONES_URL },
		},
	],
});
