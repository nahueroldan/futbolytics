import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import leagues from "./routes/leagues";
import teams from "./routes/teams";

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
    description: "Football analytics API — leagues, teams, seasons, and fixtures",
  },
});

api.get("/docs", (c) => {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Futbolytics API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({
        url: "/api/doc.json",
        dom_id: "#swagger-ui",
        presets: [SwaggerUIBundle.presets.apis],
      });
    };
  </script>
</body>
</html>`;
  return c.html(html);
});
