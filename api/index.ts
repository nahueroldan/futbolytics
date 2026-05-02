import { Hono } from "hono";
import { cacheMiddleware } from "./middleware/cache";
import routes from "./routes";

export const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

// Apply cache middleware to all API routes (middleware internally
// filters to GET + cacheable path prefixes only)
app.use("/api/*", cacheMiddleware);

app.route("/", routes);

export type AppType = typeof app;
