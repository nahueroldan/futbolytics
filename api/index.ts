import { Hono } from "hono";
import routes from "./openapi";

export const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

// Vercel Cron: runs daily per vercel.json
app.get("/cron/update-scores", (c) => c.json({ message: "cron placeholder" }));

app.route("/", routes);

export type AppType = typeof app;
