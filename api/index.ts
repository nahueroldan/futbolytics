import { Hono } from "hono";
import { cacheMiddleware } from "./middleware/cache";
import routes from "./openapi";

export const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

// Vercel Cron: runs daily per vercel.json
app.get("/cron/update-scores", (c) => c.json({ message: "cron placeholder" }));

// Apply cache middleware to all API routes (middleware internally
// filters to GET + cacheable path prefixes only)
app.use("/*", cacheMiddleware);

app.route("/", routes);

export type AppType = typeof app;
