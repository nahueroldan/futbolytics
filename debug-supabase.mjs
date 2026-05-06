import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://yxvssxrtpvljpsgvxnxd.supabase.co",
  "sb_publishable_AiHPs8B4rJv5DryAENvqhQ_OL_e1466"
);

async function main() {
  console.log("=== Seasons ===");
  const { data: seasons, error: seasonsError } = await supabase
    .from("seasons")
    .select("id, league_id, year_start, is_current, name")
    .order("year_start", { ascending: false })
    .limit(5);
  console.log(seasonsError || seasons);

  console.log("\n=== Leagues ===");
  const { data: leagues, error: leaguesError } = await supabase
    .from("leagues")
    .select("id, slug, name")
    .eq("slug", "liga-profesional")
    .single();
  console.log(leaguesError || leagues);

  console.log("\n=== Current season by league slug (join) ===");
  const { data: currentSeason, error: currentSeasonError } = await supabase
    .from("seasons")
    .select("id, leagues(slug)")
    .eq("leagues.slug", "liga-profesional")
    .eq("is_current", true)
    .order("year_start", { ascending: false })
    .limit(1);
  console.log(currentSeasonError || currentSeason);

  console.log("\n=== Current season by league_id ===");
  if (leagues && !leaguesError) {
    const { data: cs2, error: cs2Error } = await supabase
      .from("seasons")
      .select("id, league_id, is_current, name")
      .eq("league_id", leagues.id)
      .eq("is_current", true)
      .order("year_start", { ascending: false })
      .limit(1);
    console.log(cs2Error || cs2);
  }

  console.log("\n=== team_season_stats count ===");
  const { count: tssCount, error: tssCountError } = await supabase
    .from("team_season_stats")
    .select("*", { count: "exact", head: true });
  console.log(tssCountError || tssCount);

  console.log("\n=== team_season_stats sample ===");
  const { data: tssSample, error: tssSampleError } = await supabase
    .from("team_season_stats")
    .select("season_id, group_name, points, played")
    .limit(5);
  console.log(tssSampleError || tssSample);

  console.log("\n=== player_stats count ===");
  const { count: psCount, error: psCountError } = await supabase
    .from("player_stats")
    .select("*", { count: "exact", head: true });
  console.log(psCountError || psCount);

  console.log("\n=== player_stats sample ===");
  const { data: psSample, error: psSampleError } = await supabase
    .from("player_stats")
    .select("season_id, stat_type, value")
    .limit(10);
  console.log(psSampleError || psSample);
}

main().catch(console.error);
