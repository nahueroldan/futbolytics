import { Hono } from "hono";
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
  const perPage = Math.min(
    100,
    Math.max(1, Number.parseInt(c.req.query("per_page") ?? "20", 10)),
  );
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

function resolveDescription(
  translations: LeagueTranslation[],
  locale: string,
): string | null {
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

const leagues = new Hono();

/**
 * GET /api/leagues
 * Query params: ?locale=es&country_code=AR&tier=1&page=1&per_page=20
 */
leagues.get("/", async (c) => {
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
    mapLeagueWithTranslations(
      league,
      translationsByLeague.get(league.id) ?? [],
      locale,
    ),
  );

  return c.json<PaginatedResponse<LeagueWithTranslations>>({
    data: mapped,
    meta: { total: count ?? 0, page, per_page: perPage },
  });
});

/**
 * GET /api/leagues/:slug
 */
leagues.get("/:slug", async (c) => {
  const locale = resolveLocale(c);
  const slug = c.req.param("slug");

  const leagueResult = await supabase
    .from("leagues")
    .select("*")
    .eq("slug", slug)
    .single();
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

  const mapped = mapLeagueWithTranslations(
    league,
    translationsData ?? [],
    locale,
  );

  return c.json<ApiResponse<LeagueWithTranslations>>({ data: mapped });
});

/**
 * GET /api/leagues/:slug/seasons
 */
leagues.get("/:slug/seasons", async (c) => {
  const slug = c.req.param("slug");

  const leagueResult = await supabase
    .from("leagues")
    .select("id")
    .eq("slug", slug)
    .single();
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
});

export default leagues;
