import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ApiResponse } from "@/api/modules/shared/types";
import { supabase } from "@/lib/db";
import { getPlayer, getSquad, getTopPlayers } from "./service";
import type { PlayerDetail, SquadResponse, TopPlayer } from "./types";

export async function handleGetSquad(c: Context) {
	const slug = c.req.param("slug");
	if (!slug) {
		throw new HTTPException(400, { message: "Team slug is required" });
	}

	const result = await getSquad(slug);

	if (!result) {
		throw new HTTPException(404, { message: "Team not found" });
	}

	return c.json<ApiResponse<SquadResponse>>({ data: result });
}

export async function handleGetPlayer(c: Context) {
	const slug = c.req.param("slug");
	if (!slug) {
		throw new HTTPException(400, { message: "Player slug is required" });
	}

	const result = await getPlayer(slug);

	if (!result) {
		throw new HTTPException(404, { message: "Player not found" });
	}

	return c.json<ApiResponse<PlayerDetail>>({ data: result });
}

export async function handleTopPlayers(c: Context, statType: string) {
	const season = c.req.query("season");
	let seasonId = season;

	if (!seasonId) {
		const { data: currentSeason, error: seasonError } = await supabase
			.from("seasons")
			.select("id, leagues(slug)")
			.eq("leagues.slug", "liga-profesional")
			.eq("is_current", true)
			.order("year_start", { ascending: false })
			.limit(1);
		// reason: Supabase join select lacks a precise TS type
		const typedSeason = currentSeason as unknown as Array<{ id: string }>;
		if (!seasonError && typedSeason && typedSeason.length > 0) {
			seasonId = typedSeason[0].id;
		}
	}

	if (!seasonId) {
		throw new HTTPException(404, { message: "No current season found" });
	}

	const data = await getTopPlayers(seasonId, statType);

	return c.json<ApiResponse<TopPlayer[]>>({ data });
}
