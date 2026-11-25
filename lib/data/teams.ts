import { cache } from "react";
import { query } from "@/lib/db";
import type { TeamRef } from "./types";

/** Los 30 equipos, por nombre. */
export const getTeams = cache(async (): Promise<TeamRef[]> => {
	const { data } = await query<{
		id: string;
		name: string;
		slug: string;
		short_code: string | null;
	}>("SELECT id, name, slug, short_code FROM teams ORDER BY name");
	return (data ?? []).map((t) => ({
		id: t.id,
		name: t.name,
		slug: t.slug,
		shortCode: t.short_code,
	}));
});

export async function getTeamBySlug(slug: string): Promise<TeamRef | null> {
	const teams = await getTeams();
	return teams.find((t) => t.slug === slug) ?? null;
}
