import {
	getPlayerBySlug,
	getSquadByTeamSlug,
	getTopPlayers as getTopPlayersFromRepo,
} from "./repository";
import type {
	PlayerDetail,
	PlayerDetailRow,
	PlayerWithDetails,
	SquadPlayerRow,
	SquadResponse,
	TopPlayer,
	TopPlayerRow,
} from "./types";

function mapPlayerWithDetails(row: SquadPlayerRow): PlayerWithDetails {
	return {
		id: row.players.id,
		slug: row.players.slug,
		name: row.players.name,
		shirt_number: row.shirt_number,
		position: {
			code: row.players.position?.code ?? "",
			label: row.players.position?.label ?? "",
		},
		nationality: {
			code: row.players.nationality?.code ?? "",
			name: row.players.nationality?.name ?? "",
			flag_url: row.players.nationality?.flag_url ?? null,
		},
		date_of_birth: row.players.date_of_birth,
		height_cm: row.players.height_cm,
		weight_kg: row.players.weight_kg,
		photo_url: row.players.photo_url,
	};
}

function mapPlayerDetail(row: PlayerDetailRow): PlayerDetail {
	const currentTeam = row.player_team_seasons[0]?.teams;
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		shirt_number: row.player_team_seasons[0]?.shirt_number ?? null,
		position: {
			code: row.position?.code ?? "",
			label: row.position?.label ?? "",
		},
		nationality: {
			code: row.nationality?.code ?? "",
			name: row.nationality?.name ?? "",
			flag_url: row.nationality?.flag_url ?? null,
		},
		team: {
			id: currentTeam?.id ?? "",
			slug: currentTeam?.slug ?? "",
			name: currentTeam?.name ?? currentTeam?.slug ?? "",
		},
		date_of_birth: row.date_of_birth,
		height_cm: row.height_cm,
		weight_kg: row.weight_kg,
		photo_url: row.photo_url,
	};
}

function mapTopPlayer(row: TopPlayerRow, index: number): TopPlayer {
	return {
		position: index + 1,
		player: {
			id: row.player?.id ?? "",
			name: row.player?.name ?? "",
			slug: row.player?.slug ?? "",
			photo_url: row.player?.photo_url ?? null,
		},
		team: row.player?.team?.[0]?.team ?? null,
		value: row.value ?? 0,
	};
}

export async function getTopPlayers(
	seasonId: string,
	statType: string,
): Promise<TopPlayer[]> {
	const result = await getTopPlayersFromRepo(seasonId, statType);
	const rows = (result.data ?? []) as TopPlayerRow[];
	return rows.map(mapTopPlayer);
}

export async function getSquad(slug: string): Promise<SquadResponse | null> {
	const { team, players } = await getSquadByTeamSlug(slug);

	if (!team) {
		return null;
	}

	const squad = players.map(mapPlayerWithDetails);

	return { team: { id: team.id, slug: team.slug, name: team.name }, squad };
}

export async function getPlayer(slug: string): Promise<PlayerDetail | null> {
	const result = await getPlayerBySlug(slug);
	const row = result.data as PlayerDetailRow | null;
	const error = result.error;

	if (error) {
		if (error.code === "PGRST116") {
			return null;
		}
		throw new Error(error.message);
	}

	if (!row) {
		return null;
	}

	return mapPlayerDetail(row);
}
