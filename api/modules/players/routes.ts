import { Hono } from "hono";
import {
	cacheControl,
	DYNAMIC_TTL,
	STATIC_TTL,
} from "@/api/middleware/cache-control";
import { handleGetPlayer, handleGetSquad, handleTopPlayers } from "./handlers";

const players = new Hono();

players.get("/teams/:slug/squad", cacheControl(STATIC_TTL), handleGetSquad);
players.get("/players/top-scorers", cacheControl(DYNAMIC_TTL), (c) =>
	handleTopPlayers(c, "goals"),
);
players.get("/players/top-assists", cacheControl(DYNAMIC_TTL), (c) =>
	handleTopPlayers(c, "assists"),
);
players.get("/players/top-cards", cacheControl(DYNAMIC_TTL), (c) =>
	handleTopPlayers(c, "yellow_cards"),
);
players.get("/players/:slug", cacheControl(STATIC_TTL), handleGetPlayer);

export default players;
