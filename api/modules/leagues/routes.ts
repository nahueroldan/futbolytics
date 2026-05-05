import { Hono } from "hono";
import {
	getLeagueDetail,
	getLeagueSeasons,
	handleGetStandings,
	listLeagues,
} from "./handlers";

const leagues = new Hono();

leagues.get("/", listLeagues);
leagues.get("/:slug", getLeagueDetail);
leagues.get("/:slug/seasons", getLeagueSeasons);
leagues.get("/:slug/standings", handleGetStandings);

export default leagues;
