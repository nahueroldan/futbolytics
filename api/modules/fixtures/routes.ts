import { Hono } from "hono";
import { handleGetFixture, handleListFixtures } from "./handlers";

const fixtures = new Hono();

fixtures.get("/", handleListFixtures);
fixtures.get("/:id", handleGetFixture);

export default fixtures;
