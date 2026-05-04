import { Hono } from "hono";
import { handleGetSquad, handleGetPlayer } from "./handlers";

const players = new Hono();

players.get("/teams/:slug/squad", handleGetSquad);
players.get("/players/:slug", handleGetPlayer);

export default players;
