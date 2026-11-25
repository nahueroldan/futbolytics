import { Hono } from "hono";
import { cacheControl, DYNAMIC_TTL } from "@/api/middleware/cache-control";
import { handleGetFixture, handleListFixtures } from "./handlers";

const fixtures = new Hono();

fixtures.get("/", cacheControl(DYNAMIC_TTL), handleListFixtures);
fixtures.get("/:id", cacheControl(DYNAMIC_TTL), handleGetFixture);

export default fixtures;
