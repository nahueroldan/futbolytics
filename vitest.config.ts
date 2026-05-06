import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./"),
		},
	},
	test: {
		globals: true,
		environment: "node",
		include: ["tests/**/*.test.ts"],
		coverage: {
			provider: "v8",
			reporter: ["text", "json", "html", "lcov"],
			thresholds: {
				lines: 80,
				statements: 80,
				functions: 80,
				branches: 80,
			},
			include: ["api/**/*.ts", "lib/**/*.ts", "scripts/**/*.ts"],
			exclude: [
				"**/*.test.ts",
				"**/*.d.ts",
				"**/node_modules/**",
				"**/.next/**",
				"vitest.config.ts",
				// Files that don't need unit testing
				"api/modules/**/routes.ts", // Route registration only
				"api/modules/**/schemas.ts", // Zod schemas (type-only)
				"api/modules/**/types.ts", // Type definitions
				"api/modules/**/repository.ts", // Supabase queries (mock in handlers)
				"api/index.ts", // App entry point
				"api/openapi.ts", // OpenAPI spec (static)
				"scripts/seed.ts", // Seed script (separate testing)
				"scripts/sync-*.ts", // Sync scripts (tested via manual runs)
				"scripts/generate-schema.ts", // Schema generation script (no unit tests)
				"scripts/pipeline/**/*.ts",
			],
		},
	},
});
