import { Hono } from "hono";
import { getLeagueDetail, getLeagueSeasons, listLeagues } from "./handlers";

const leagues = new Hono();

leagues.get("/", listLeagues);
leagues.get("/:slug", getLeagueDetail);
leagues.get("/:slug/seasons", getLeagueSeasons);

export default leagues;
