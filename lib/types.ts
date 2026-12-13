// ============================================================================
// futbolytics — TypeScript types of the database schema (source of truth: db/migrations)
// Keep in sync with the database schema.
// ============================================================================

// ── Primitive helpers ────────────────────────────────────────────────────────
type UUID = string;
type Timestamp = string;

// ── Enums ────────────────────────────────────────────────────────────────────
export type LeagueType = "league" | "cup";
export type FixtureStatus =
	| "scheduled"
	| "live"
	| "finished"
	| "postponed"
	| "cancelled";

// ── Tables ───────────────────────────────────────────────────────────────────

export interface League {
	id: UUID;
	slug: string;
	country_code: string | null;
	tier: number;
	type: LeagueType;
	logo_url: string | null;
	created_at: Timestamp;
	updated_at: Timestamp;
}

export interface Team {
	id: UUID;
	slug: string;
	name: string | null;
	short_code: string;
	country_code: string | null;
	founded_year: number | null;
	stadium_name: string | null;
	stadium_capacity: number | null;
	logo_url: string | null;
	created_at: Timestamp;
	updated_at: Timestamp;
}

export interface Country {
	code: string;
	name: string;
	flag_url: string | null;
}

export interface Position {
	code: string;
	label: string;
	sort_order: number;
}

export interface Player {
	id: UUID;
	slug: string;
	name: string;
	date_of_birth: string | null;
	nationality: string; // FK → countries.code
	height_cm: number | null;
	weight_kg: number | null;
	photo_url: string | null;
	created_at: Timestamp;
	updated_at: Timestamp;
}

export interface PlayerTeamSeason {
	player_id: UUID;
	team_id: UUID;
	season_id: UUID;
	shirt_number: number | null;
	position_code: string; // FK → positions.code
	is_current: boolean;
}

export interface Translation {
	key: string;
	locale: string;
	value: string;
}

export interface LeagueTranslation {
	league_id: UUID;
	locale: string;
	name: string;
	description: string | null;
}

export interface Season {
	id: UUID;
	league_id: UUID;
	name: string;
	year_start: number;
	year_end: number;
	is_current: boolean;
	created_at: Timestamp;
}

export interface Fixture {
	id: UUID;
	season_id: UUID;
	home_team_id: UUID;
	away_team_id: UUID;
	match_date: Timestamp;
	round: number;
	stadium_id: UUID | null;
	status: FixtureStatus;
	home_score: number | null;
	away_score: number | null;
	phase_id: UUID;
	created_at: Timestamp;
	updated_at: Timestamp;
}

// ── Fases, reglamento y operación del pipeline ───────────────────────────────

export type SeasonPhaseKind = "regular" | "playoff" | "desempate";

export interface SeasonPhase {
	id: UUID;
	season_id: UUID;
	slug: string;
	name: string;
	kind: SeasonPhaseKind;
	counts_for_annual: boolean;
	counts_for_relegation: boolean;
	starts_on: string | null;
	ends_on: string | null;
	created_at: Timestamp;
}

export interface TeamPhaseGroup {
	phase_id: UUID;
	team_id: UUID;
	group_name: string;
}

export interface SeasonRulesRow {
	season_id: UUID;
	rules: unknown;
	source_url: string;
	verified_at: string | null;
	created_at: Timestamp;
	updated_at: Timestamp;
}

export interface RelegationSeasonTotal {
	team_id: UUID;
	season_id: UUID;
	points: number;
	played: number;
	source: string;
	source_url: string | null;
	created_at: Timestamp;
}

export interface PointAdjustment {
	id: UUID;
	team_id: UUID;
	season_id: UUID;
	phase_id: UUID | null;
	points: number;
	applies_to: string[];
	reason: string;
	source_url: string | null;
	created_at: Timestamp;
}

export interface DataQualityIssue {
	id: UUID;
	kind: string;
	entity_type: string | null;
	entity_id: string | null;
	source: string | null;
	details: unknown;
	first_seen: Timestamp;
	last_seen: Timestamp;
	resolved_at: Timestamp | null;
}

export interface SyncLog {
	id: UUID;
	source: string;
	started_at: Timestamp;
	finished_at: Timestamp | null;
	rows_inserted: number | null;
	rows_updated: number | null;
	status: string;
	error_message: string | null;
	created_at: Timestamp;
	mode: string | null;
	payload_hash: string | null;
	warnings: unknown;
	source_used: string | null;
}
