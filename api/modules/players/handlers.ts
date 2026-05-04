import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ApiResponse } from "@/api/modules/shared/types";
import type { PlayerWithDetails, PlayerDetail, SquadResponse } from "./types";
import { getSquad, getPlayer } from "./service";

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
