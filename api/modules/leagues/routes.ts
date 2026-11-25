import { Hono } from "hono";
import {
	cacheControl,
	DYNAMIC_TTL,
	STATIC_TTL,
} from "@/api/middleware/cache-control";
import {
	getLeagueDetail,
	getLeagueSeasons,
	handleGetStandings,
	listLeagues,
} from "./handlers";

const leagues = new Hono();

leagues.get("/", cacheControl(STATIC_TTL), listLeagues);
leagues.get("/:slug", cacheControl(STATIC_TTL), getLeagueDetail);
leagues.get("/:slug/seasons", cacheControl(STATIC_TTL), getLeagueSeasons);
leagues.get("/:slug/standings", cacheControl(DYNAMIC_TTL), handleGetStandings);

export default leagues;
