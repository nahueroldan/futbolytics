import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { supabase } from "@/lib/db";
import type { Fixture, League, Season, Team, TeamTranslation } from "@/lib/types";

// ── Types ────────────────────────────────────────────────────────────────────

export interface TeamWithTranslations {
  id: string;
  slug: string;
  short_code: string;
  country_code: string;
  founded_year: number | null;
  stadium_name: string | null;
  stadium_capacity: number | null;
  logo_url: string | null;
  name: string;
  short_name: string | null;
  translations: {
    locale: string;
    name: string;
    short_name: string | null;
  }[];
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    per_page: number;
  };
}

export interface ApiResponse<T> {
  data: T;
}

// ── Zod schemas ──────────────────────────────────────────────────────────────

const teamTranslationSchema = z.object({
  locale: z.string(),
  name: z.string(),
  short_name: z.string().nullable(),
});

const teamWithTranslationsSchema = z.object({
  id: z.string(),
  slug: z.string(),
  short_code: z.string(),
  country_code: z.string(),
  founded_year: z.number().nullable(),
  stadium_name: z.string().nullable(),
  stadium_capacity: z.number().nullable(),
  logo_url: z.string().nullable(),
  name: z.string(),
  short_name: z.string().nullable(),
  translations: z.array(teamTranslationSchema),
});

const paginatedTeamResponseSchema = z.object({
  data: z.array(teamWithTranslationsSchema),
  meta: z.object({
    total: z.number(),
    page: z.number(),
    per_page: z.number(),
  }),
});

const apiResponseTeamSchema = z.object({
  data: teamWithTranslationsSchema,
});

const leagueSchema = z.object({
  id: z.string(),
  slug: z.string(),
  country_code: z.string(),
  tier: z.number(),
  type: z.enum(["league", "cup"]),
  logo_url: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

const apiResponseLeaguesSchema = z.object({
  data: z.array(leagueSchema),
});

const teamQuerySchema = z.object({
  locale: z.string().optional(),
  country_code: z.string().optional(),
  page: z.coerce.number().optional(),
  per_page: z.coerce.number().optional(),
});

const teamPathParamSchema = z.object({
  slug: z.string(),
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function resolveLocale(c: Context): string {
  const queryLocale = c.req.query("locale");
  if (queryLocale) return queryLocale;

  const acceptLang = c.req.header("Accept-Language");
  if (acceptLang) {
    const primary = acceptLang.split(",")[0]?.split("-")[0];
    if (primary) return primary;
  }

  return "es";
}

function parsePagination(c: Context): {
  page: number;
  perPage: number;
} {
  const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10));
  const perPage = Math.min(100, Math.max(1, Number.parseInt(c.req.query("per_page") ?? "20", 10)));
  return { page, perPage };
}

function resolveName(
  translations: TeamTranslation[],
  locale: string,
  fallbackSlug: string,
): string {
  const preferred = translations.find((t) => t.locale === locale);
  if (preferred) return preferred.name;

  const fallback = translations.find((t) => t.locale === "es");
  if (fallback) return fallback.name;

  const first = translations[0];
  if (first) return first.name;

  return fallbackSlug;
}

function resolveShortName(translations: TeamTranslation[], locale: string): string | null {
  const preferred = translations.find((t) => t.locale === locale);
  if (preferred) return preferred.short_name;

  const fallback = translations.find((t) => t.locale === "es");
  if (fallback) return fallback.short_name;

  return null;
}

function mapTeamWithTranslations(
  team: Team,
  translations: TeamTranslation[],
  locale: string,
): TeamWithTranslations {
  return {
    id: team.id,
    slug: team.slug,
    short_code: team.short_code,
    country_code: team.country_code,
    founded_year: team.founded_year,
    stadium_name: team.stadium_name,
    stadium_capacity: team.stadium_capacity,
    logo_url: team.logo_url,
    name: resolveName(translations, locale, team.slug),
    short_name: resolveShortName(translations, locale),
    translations: translations.map((t) => ({
      locale: t.locale,
      name: t.name,
      short_name: t.short_name,
    })),
  };
}

// ── Router ───────────────────────────────────────────────────────────────────

const teams = new OpenAPIHono();

/**
 * GET /api/teams
 * Query params: ?locale=es&country_code=AR&page=1&per_page=20
 */
teams.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Teams"],
    request: {
      query: teamQuerySchema,
    },
    responses: {
      200: {
        description: "Paginated list of teams with translations",
        content: {
          "application/json": {
            schema: paginatedTeamResponseSchema,
          },
        },
      },
      500: {
        description: "Internal server error",
      },
    },
  }),
  async (c) => {
    const locale = resolveLocale(c);
    const { page, perPage } = parsePagination(c);
    const countryCode = c.req.query("country_code");

    let query = supabase.from("teams").select("*", { count: "exact" });

    if (countryCode) {
      query = query.eq("country_code", countryCode);
    }

    const from = (page - 1) * perPage;
    const to = from + perPage - 1;

    const result = await query.order("slug").range(from, to);
    const teamsData = result.data as Team[] | null;
    const count = result.count;
    const error = result.error;

    if (error) {
      throw new HTTPException(500, { message: error.message });
    }

    if (!teamsData || teamsData.length === 0) {
      return c.json<PaginatedResponse<TeamWithTranslations>>({
        data: [],
        meta: { total: count ?? 0, page, per_page: perPage },
      });
    }

    const teamIds = teamsData.map((t) => t.id);

    const translationsResult = await supabase
      .from("team_translations")
      .select("*")
      .in("team_id", teamIds);
    const translationsData = translationsResult.data as TeamTranslation[] | null;
    const translationsError = translationsResult.error;

    if (translationsError) {
      throw new HTTPException(500, { message: translationsError.message });
    }

    const translationsByTeam = new Map<string, TeamTranslation[]>();
    for (const t of translationsData ?? []) {
      const existing = translationsByTeam.get(t.team_id);
      if (existing) {
        existing.push(t);
      } else {
        translationsByTeam.set(t.team_id, [t]);
      }
    }

    const mapped = teamsData.map((team) =>
      mapTeamWithTranslations(team, translationsByTeam.get(team.id) ?? [], locale),
    );

    return c.json<PaginatedResponse<TeamWithTranslations>>({
      data: mapped,
      meta: { total: count ?? 0, page, per_page: perPage },
    });
  },
);

/**
 * GET /api/teams/:slug
 */
teams.openapi(
  createRoute({
    method: "get",
    path: "/{slug}",
    tags: ["Teams"],
    request: {
      params: teamPathParamSchema,
    },
    responses: {
      200: {
        description: "Team details with translations",
        content: {
          "application/json": {
            schema: apiResponseTeamSchema,
          },
        },
      },
      404: {
        description: "Team not found",
      },
      500: {
        description: "Internal server error",
      },
    },
  }),
  async (c) => {
    const locale = resolveLocale(c);
    const slug = c.req.param("slug");

    const teamResult = await supabase.from("teams").select("*").eq("slug", slug).single();
    const team = teamResult.data as Team | null;
    const error = teamResult.error;

    if (error) {
      if (error.code === "PGRST116") {
        throw new HTTPException(404, { message: "Team not found" });
      }
      throw new HTTPException(500, { message: error.message });
    }

    if (!team) {
      throw new HTTPException(404, { message: "Team not found" });
    }

    const translationsResult = await supabase
      .from("team_translations")
      .select("*")
      .eq("team_id", team.id);
    const translationsData = translationsResult.data as TeamTranslation[] | null;
    const translationsError = translationsResult.error;

    if (translationsError) {
      throw new HTTPException(500, { message: translationsError.message });
    }

    const mapped = mapTeamWithTranslations(team, translationsData ?? [], locale);

    return c.json<ApiResponse<TeamWithTranslations>>({ data: mapped });
  },
);

/**
 * GET /api/teams/:slug/leagues
 * Logic: Leagues where the team participated (JOIN fixtures → seasons → leagues).
 */
teams.openapi(
  createRoute({
    method: "get",
    path: "/{slug}/leagues",
    tags: ["Teams"],
    request: {
      params: teamPathParamSchema,
    },
    responses: {
      200: {
        description: "Leagues where the team participated",
        content: {
          "application/json": {
            schema: apiResponseLeaguesSchema,
          },
        },
      },
      404: {
        description: "Team not found",
      },
      500: {
        description: "Internal server error",
      },
    },
  }),
  async (c) => {
    const slug = c.req.param("slug");

    const teamResult = await supabase.from("teams").select("id").eq("slug", slug).single();
    const team = teamResult.data as Pick<Team, "id"> | null;
    const teamError = teamResult.error;

    if (teamError) {
      if (teamError.code === "PGRST116") {
        throw new HTTPException(404, { message: "Team not found" });
      }
      throw new HTTPException(500, { message: teamError.message });
    }

    if (!team) {
      throw new HTTPException(404, { message: "Team not found" });
    }

    // Find distinct season_ids where this team has fixtures
    const fixturesResult = await supabase
      .from("fixtures")
      .select("season_id")
      .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`);
    const fixtures = fixturesResult.data as Pick<Fixture, "season_id">[] | null;
    const fixturesError = fixturesResult.error;

    if (fixturesError) {
      throw new HTTPException(500, { message: fixturesError.message });
    }

    if (!fixtures || fixtures.length === 0) {
      return c.json<ApiResponse<League[]>>({ data: [] });
    }

    const seasonIds = [...new Set(fixtures.map((f) => f.season_id))];

    const seasonsResult = await supabase.from("seasons").select("league_id").in("id", seasonIds);
    const seasons = seasonsResult.data as Pick<Season, "league_id">[] | null;
    const seasonsError = seasonsResult.error;

    if (seasonsError) {
      throw new HTTPException(500, { message: seasonsError.message });
    }

    if (!seasons || seasons.length === 0) {
      return c.json<ApiResponse<League[]>>({ data: [] });
    }

    const leagueIds = [...new Set(seasons.map((s) => s.league_id))];

    const leaguesResult = await supabase
      .from("leagues")
      .select("*")
      .in("id", leagueIds)
      .order("slug");
    const leaguesData = leaguesResult.data as League[] | null;
    const leaguesError = leaguesResult.error;

    if (leaguesError) {
      throw new HTTPException(500, { message: leaguesError.message });
    }

    return c.json<ApiResponse<League[]>>({ data: leaguesData ?? [] });
  },
);

export default teams;
