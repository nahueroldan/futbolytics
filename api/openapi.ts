import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import leagues from "./routes/leagues";
import teams from "./routes/teams";

// swagger-ui-dist's absolutePath() resolves incorrectly in Next.js server
// environment; resolve the package directory directly instead.
const require = createRequire(import.meta.url);
const swaggerUiDistPath = dirname(require.resolve("swagger-ui-dist/package.json"));

export const api = new OpenAPIHono();

// ── Health check ─────────────────────────────────────────────────────────────

api.openapi(
  createRoute({
    method: "get",
    path: "/health",
    tags: ["Health"],
    responses: {
      200: {
        description: "Health check",
        content: {
          "application/json": {
            schema: z.object({ status: z.string() }),
          },
        },
      },
    },
  }),
  (c) => c.json({ status: "ok" }),
);

// ── Mount resource routers ───────────────────────────────────────────────────

api.route("/leagues", leagues);
api.route("/teams", teams);

// ── OpenAPI document & Swagger UI ────────────────────────────────────────────

api.doc("/doc.json", {
  openapi: "3.1.0",
  info: {
    title: "Futbolytics API",
    version: "0.1.0",
    description:
      "Football analytics API — leagues, teams, seasons, and fixtures",
  },
});

api.get("/docs", (c) => {
  const indexHtml = readFileSync(
    join(swaggerUiDistPath, "index.html"),
    "utf-8",
  );
  const html = indexHtml.replace(
    "https://petstore.swagger.io/v2/swagger.json",
    "/api/doc.json",
  );
  return c.html(html);
});
