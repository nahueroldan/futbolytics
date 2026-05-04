import { Hono } from "hono";
import { handleGetPlayer, handleGetSquad } from "./handlers";

const players = new Hono();

players.get("/teams/:slug/squad", handleGetSquad);
players.get("/players/:slug", handleGetPlayer);

export default players;
