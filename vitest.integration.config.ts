import path from "node:path";
import { defineConfig } from "vitest/config";

// Tests de integracion contra Postgres real (TEST_DATABASE_URL, explicita), en un
// schema temporal `test_<random>` que crean y borran. No corren con `npm run test`.
export default defineConfig({
	resolve: { alias: { "@": path.resolve(__dirname, "./") } },
	test: {
		globals: true,
		environment: "node",
		include: ["tests/integration/**/*.int.ts"],
		fileParallelism: false,
		testTimeout: 60_000,
		hookTimeout: 60_000,
	},
});
