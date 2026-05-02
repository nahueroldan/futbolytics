// ============================================================================
// futbolytics — TypeScript types derived from lib/schema.sql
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
  country_code: string;
  tier: number;
  type: LeagueType;
  logo_url: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Team {
  id: UUID;
  slug: string;
  short_code: string;
  country_code: string;
  founded_year: number | null;
  stadium_name: string | null;
  stadium_capacity: number | null;
  logo_url: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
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

export interface TeamTranslation {
  team_id: UUID;
  locale: string;
  name: string;
  short_name: string | null;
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
  created_at: Timestamp;
  updated_at: Timestamp;
}

// ── Supabase Database type (for typed client) ────────────────────────────────
// This shape is what @supabase/supabase-js expects for generic typing.
// When using the Supabase CLI `supabase gen types typescript`, this will be
// auto-generated. Kept here manually to avoid a build dependency until CI is
// set up.

export interface Database {
  public: {
    Tables: {
      leagues: {
        Row: League;
        Insert: Omit<League, "id" | "created_at" | "updated_at"> &
          Partial<Pick<League, "id" | "created_at" | "updated_at">>;
        Update: Partial<
          Omit<League, "id" | "created_at" | "updated_at"> &
            Pick<League, "id">
        >;
      };
      teams: {
        Row: Team;
        Insert: Omit<Team, "id" | "created_at" | "updated_at"> &
          Partial<Pick<Team, "id" | "created_at" | "updated_at">>;
        Update: Partial<
          Omit<Team, "id" | "created_at" | "updated_at"> & Pick<Team, "id">
        >;
      };
      translations: {
        Row: Translation;
        Insert: Translation;
        Update: Partial<Translation>;
      };
      league_translations: {
        Row: LeagueTranslation;
        Insert: LeagueTranslation;
        Update: Partial<LeagueTranslation>;
      };
      team_translations: {
        Row: TeamTranslation;
        Insert: TeamTranslation;
        Update: Partial<TeamTranslation>;
      };
      seasons: {
        Row: Season;
        Insert: Omit<Season, "id" | "created_at"> &
          Partial<Pick<Season, "id" | "created_at">>;
        Update: Partial<Omit<Season, "id" | "created_at"> & Pick<Season, "id">>;
      };
      fixtures: {
        Row: Fixture;
        Insert: Omit<Fixture, "id" | "created_at" | "updated_at"> &
          Partial<Pick<Fixture, "id" | "created_at" | "updated_at">>;
        Update: Partial<
          Omit<Fixture, "id" | "created_at" | "updated_at"> &
            Pick<Fixture, "id">
        >;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
