import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { supabase } from "@/lib/db";
import type { League, LeagueTranslation, Season } from "@/lib/types";

// ── Types ────────────────────────────────────────────────────────────────────

export interface LeagueWithTranslations {
  id: string;
  slug: string;
  country_code: string;
  tier: number;
  type: "league" | "cup";
  logo_url: string | null;
  name: string;
  description: string | null;
  translations: {
    locale: string;
    name: string;
    description: string | null;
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

const leagueTranslationSchema = z.object({
  locale: z.string(),
  name: z.string(),
  description: z.string().nullable(),
});

const leagueWithTranslationsSchema = z.object({
  id: z.string(),
  slug: z.string(),
  country_code: z.string(),
  tier: z.number(),
  type: z.enum(["league", "cup"]),
  logo_url: z.string().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  translations: z.array(leagueTranslationSchema),
});

const paginatedLeagueResponseSchema = z.object({
  data: z.array(leagueWithTranslationsSchema),
  meta: z.object({
    total: z.number(),
    page: z.number(),
    per_page: z.number(),
  }),
});

const apiResponseLeagueSchema = z.object({
  data: leagueWithTranslationsSchema,
});

const seasonSchema = z.object({
  id: z.string(),
  league_id: z.string(),
  name: z.string(),
  year_start: z.number(),
  year_end: z.number(),
  is_current: z.boolean(),
  created_at: z.string(),
});

const apiResponseSeasonsSchema = z.object({
  data: z.array(seasonSchema),
});

const leagueQuerySchema = z.object({
  locale: z.string().optional(),
  country_code: z.string().optional(),
  tier: z.coerce.number().optional(),
  page: z.coerce.number().optional(),
  per_page: z.coerce.number().optional(),
});

const leaguePathParamSchema = z.object({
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
  translations: LeagueTranslation[],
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

function resolveDescription(translations: LeagueTranslation[], locale: string): string | null {
  const preferred = translations.find((t) => t.locale === locale);
  if (preferred) return preferred.description;

  const fallback = translations.find((t) => t.locale === "es");
  if (fallback) return fallback.description;

  return null;
}

function mapLeagueWithTranslations(
  league: League,
  translations: LeagueTranslation[],
  locale: string,
): LeagueWithTranslations {
  return {
    id: league.id,
    slug: league.slug,
    country_code: league.country_code,
    tier: league.tier,
    type: league.type,
    logo_url: league.logo_url,
    name: resolveName(translations, locale, league.slug),
    description: resolveDescription(translations, locale),
    translations: translations.map((t) => ({
      locale: t.locale,
      name: t.name,
      description: t.description,
    })),
  };
}

// ── Router ───────────────────────────────────────────────────────────────────

const leagues = new OpenAPIHono();

/**
 * GET /api/leagues
 * Query params: ?locale=es&country_code=AR&tier=1&page=1&per_page=20
 */
leagues.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Leagues"],
    request: {
      query: leagueQuerySchema,
    },
    responses: {
      200: {
        description: "Paginated list of leagues with translations",
        content: {
          "application/json": {
            schema: paginatedLeagueResponseSchema,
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
    const tier = c.req.query("tier");

    let query = supabase.from("leagues").select("*", { count: "exact" });

    if (countryCode) {
      query = query.eq("country_code", countryCode);
    }
    if (tier) {
      const tierNum = Number.parseInt(tier, 10);
      if (!Number.isNaN(tierNum)) {
        query = query.eq("tier", tierNum);
      }
    }

    const from = (page - 1) * perPage;
    const to = from + perPage - 1;

    const result = await query.order("slug").range(from, to);
    const leaguesData = result.data as League[] | null;
    const count = result.count;
    const error = result.error;

    if (error) {
      throw new HTTPException(500, { message: error.message });
    }

    if (!leaguesData || leaguesData.length === 0) {
      return c.json<PaginatedResponse<LeagueWithTranslations>>({
        data: [],
        meta: { total: count ?? 0, page, per_page: perPage },
      });
    }

    const leagueIds = leaguesData.map((l) => l.id);

    const translationsResult = await supabase
      .from("league_translations")
      .select("*")
      .in("league_id", leagueIds);
    const translationsData = translationsResult.data as LeagueTranslation[] | null;
    const translationsError = translationsResult.error;

    if (translationsError) {
      throw new HTTPException(500, { message: translationsError.message });
    }

    const translationsByLeague = new Map<string, LeagueTranslation[]>();
    for (const t of translationsData ?? []) {
      const existing = translationsByLeague.get(t.league_id);
      if (existing) {
        existing.push(t);
      } else {
        translationsByLeague.set(t.league_id, [t]);
      }
    }

    const mapped = leaguesData.map((league) =>
      mapLeagueWithTranslations(league, translationsByLeague.get(league.id) ?? [], locale),
    );

    return c.json<PaginatedResponse<LeagueWithTranslations>>({
      data: mapped,
      meta: { total: count ?? 0, page, per_page: perPage },
    });
  },
);

/**
 * GET /api/leagues/:slug
 */
leagues.openapi(
  createRoute({
    method: "get",
    path: "/{slug}",
    tags: ["Leagues"],
    request: {
      params: leaguePathParamSchema,
    },
    responses: {
      200: {
        description: "League details with translations",
        content: {
          "application/json": {
            schema: apiResponseLeagueSchema,
          },
        },
      },
      404: {
        description: "League not found",
      },
      500: {
        description: "Internal server error",
      },
    },
  }),
  async (c) => {
    const locale = resolveLocale(c);
    const slug = c.req.param("slug");

    const leagueResult = await supabase.from("leagues").select("*").eq("slug", slug).single();
    const league = leagueResult.data as League | null;
    const error = leagueResult.error;

    if (error) {
      if (error.code === "PGRST116") {
        throw new HTTPException(404, { message: "League not found" });
      }
      throw new HTTPException(500, { message: error.message });
    }

    if (!league) {
      throw new HTTPException(404, { message: "League not found" });
    }

    const translationsResult = await supabase
      .from("league_translations")
      .select("*")
      .eq("league_id", league.id);
    const translationsData = translationsResult.data as LeagueTranslation[] | null;
    const translationsError = translationsResult.error;

    if (translationsError) {
      throw new HTTPException(500, { message: translationsError.message });
    }

    const mapped = mapLeagueWithTranslations(league, translationsData ?? [], locale);

    return c.json<ApiResponse<LeagueWithTranslations>>({ data: mapped });
  },
);

/**
 * GET /api/leagues/:slug/seasons
 */
leagues.openapi(
  createRoute({
    method: "get",
    path: "/{slug}/seasons",
    tags: ["Leagues"],
    request: {
      params: leaguePathParamSchema,
    },
    responses: {
      200: {
        description: "Seasons for a league",
        content: {
          "application/json": {
            schema: apiResponseSeasonsSchema,
          },
        },
      },
      404: {
        description: "League not found",
      },
      500: {
        description: "Internal server error",
      },
    },
  }),
  async (c) => {
    const slug = c.req.param("slug");

    const leagueResult = await supabase.from("leagues").select("id").eq("slug", slug).single();
    const league = leagueResult.data as Pick<League, "id"> | null;
    const leagueError = leagueResult.error;

    if (leagueError) {
      if (leagueError.code === "PGRST116") {
        throw new HTTPException(404, { message: "League not found" });
      }
      throw new HTTPException(500, { message: leagueError.message });
    }

    if (!league) {
      throw new HTTPException(404, { message: "League not found" });
    }

    const seasonsResult = await supabase
      .from("seasons")
      .select("*")
      .eq("league_id", league.id)
      .order("year_start", { ascending: false });
    const seasons = seasonsResult.data as Season[] | null;
    const seasonsError = seasonsResult.error;

    if (seasonsError) {
      throw new HTTPException(500, { message: seasonsError.message });
    }

    return c.json<ApiResponse<Season[]>>({ data: seasons ?? [] });
  },
);

export default leagues;
