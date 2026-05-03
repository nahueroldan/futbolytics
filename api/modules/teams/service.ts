import type { TeamWithTranslations } from "./types";
import type { Team } from "@/lib/types";

export function mapTeam(team: Team): TeamWithTranslations {
	return {
		id: team.id,
		slug: team.slug,
		name: team.name ?? team.slug,
		short_code: team.short_code,
		country_code: team.country_code,
		founded_year: team.founded_year,
		stadium_name: team.stadium_name,
		stadium_capacity: team.stadium_capacity,
		logo_url: team.logo_url,
		created_at: team.created_at,
		updated_at: team.updated_at,
	};
}
