import { Hono } from "hono";
import { handleGetPlayer, handleGetSquad, handleTopPlayers } from "./handlers";

const players = new Hono();

players.get("/teams/:slug/squad", handleGetSquad);
players.get("/players/:slug", handleGetPlayer);
players.get("/players/top-scorers", (c) => handleTopPlayers(c, "goals"));
players.get("/players/top-assists", (c) => handleTopPlayers(c, "assists"));
players.get("/players/top-cards", (c) => handleTopPlayers(c, "yellow_cards"));

export default players;
