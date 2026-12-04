import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./"),
			// Sin servidor de Next, unstable_cache no funciona: se usa un stub.
			"next/cache": path.resolve(
				__dirname,
				"./tests/helpers/next-cache-stub.ts",
			),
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
				"scripts/pipeline/**/*.ts",
			],
		},
	},
});
