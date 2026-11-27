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

export default defineConfig({
	testDir: "./tests/e2e",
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
