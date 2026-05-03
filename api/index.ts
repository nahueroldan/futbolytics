import { OpenAPIHono } from "@hono/zod-openapi";
import { cacheMiddleware } from "./middleware/cache";
import { api } from "./openapi";

export const app = new OpenAPIHono().basePath("/api");

// Apply cache middleware to all API routes (middleware internally
// filters to GET + cacheable path prefixes only)
app.use("/api/*", cacheMiddleware);

// Mount OpenAPI routes (health, leagues, teams, docs, doc.json)
app.route("/", api);

export type AppType = typeof app;
