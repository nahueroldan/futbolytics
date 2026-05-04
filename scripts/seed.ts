import { Pool, PoolClient } from 'pg'
import { readFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SEED_DIR = join(__dirname, '..', 'supabase', 'seed')

// ---------------------------------------------------------------------------
// Config — connection string
// ---------------------------------------------------------------------------
function buildConnectionString(): string {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error(`Error: DATABASE_URL is required for direct Postgres access.

Get it from: Supabase Dashboard → Project Settings → Database → Connection string → Direct
Format: postgresql://postgres.[project-ref]:[db-password]@db.[project-ref].supabase.co:5432/postgres

Add to .env.local:
DATABASE_URL=postgresql://postgres.yxvssxrtpvljpsgvxnxd:YOUR_DB_PASSWORD@db.yxvssxrtpvljpsgvxnxd.supabase.co:5432/postgres`)
    process.exit(1)
  }
  return url
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function readJson<T>(filename: string): T {
  const raw = readFileSync(join(SEED_DIR, filename), 'utf-8')
  return JSON.parse(raw) as T
}

// ---------------------------------------------------------------------------
// Seed: Stadiums (upsert by name)
// ---------------------------------------------------------------------------
async function seedStadiums(client: PoolClient): Promise<number> {
  console.log('\n── Stadiums ──')
  const stadiums = readJson<Array<{ name: string; city: string; capacity: number; country_code: string }>>(
    'stadiums.json',
  )
  let count = 0

  for (const s of stadiums) {
    const { rows } = await client.query(
      `INSERT INTO stadiums (name, city, capacity, country_code)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO NOTHING
       RETURNING id`,
      [s.name, s.city, s.capacity, s.country_code],
    )
    count += rows.length > 0 ? 1 : 0
  }

  console.log(`  Inserted/skipped ${count} stadiums`)
  return count
}

// ---------------------------------------------------------------------------
// Seed: Referees (upsert by name)
// ---------------------------------------------------------------------------
async function seedReferees(client: PoolClient): Promise<number> {
  console.log('\n── Referees ──')
  const referees = readJson<Array<{ name: string; nationality: string }>>('referees.json')
  let count = 0

  for (const r of referees) {
    const { rows } = await client.query(
      `INSERT INTO referees (name, nationality)
       VALUES ($1, $2)
       ON CONFLICT (name) DO NOTHING
       RETURNING id`,
      [r.name, r.nationality],
    )
    count += rows.length > 0 ? 1 : 0
  }

  console.log(`  Inserted/skipped ${count} referees`)
  return count
}

// ---------------------------------------------------------------------------
// Seed: TV Channels (upsert by name)
// ---------------------------------------------------------------------------
async function seedTvChannels(client: PoolClient): Promise<number> {
  console.log('\n── TV Channels ──')
  const channels = readJson<Array<{ name: string; country_code: string; streaming: boolean }>>(
    'tv_channels.json',
  )
  let count = 0

  for (const c of channels) {
    const { rows } = await client.query(
      `INSERT INTO tv_channels (name, country_code, streaming)
       VALUES ($1, $2, $3)
       ON CONFLICT (name) DO NOTHING
       RETURNING id`,
      [c.name, c.country_code, c.streaming],
    )
    count += rows.length > 0 ? 1 : 0
  }

  console.log(`  Inserted/skipped ${count} TV channels`)
  return count
}

// ---------------------------------------------------------------------------
// Seed: Leagues + Seasons + Translations
// ---------------------------------------------------------------------------
async function seedLeagues(client: PoolClient): Promise<Map<string, string>> {
  console.log('\n── Leagues ──')
  const config = readJson<{
    leagues: Record<
      string,
      { name: string; country: string; api_football_id: number; current_season: number; teams_folder: string }
    >
  }>('_config.json')

  const leagueIds = new Map<string, string>()

  for (const [key, league] of Object.entries(config.leagues)) {
    const slug = league.name.toLowerCase().replace(/\s+/g, '-')

    // Upsert league by slug
    const { rows: leagueRows } = await client.query(
      `INSERT INTO leagues (slug, country_code, tier, type, logo_url)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (slug) DO NOTHING
       RETURNING id`,
      [slug, league.country, 1, 'league', `/logos/${slug}.png`],
    )

    let leagueId: string
    if (leagueRows.length > 0) {
      leagueId = leagueRows[0].id
      console.log(`  Inserted league "${slug}"`)
    } else {
      // Already exists — fetch id
      const { rows } = await client.query(
        `SELECT id FROM leagues WHERE slug = $1`,
        [slug],
      )
      leagueId = rows[0].id
      console.log(`  League "${slug}" already exists`)
    }

    leagueIds.set(key, leagueId)

    // Insert season (ON CONFLICT on league_id + year_start)
    const seasonName = String(league.current_season)
    const { rows: seasonRows } = await client.query(
      `INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (league_id, year_start) DO NOTHING
       RETURNING id`,
      [leagueId, seasonName, league.current_season, league.current_season, true],
    )

    if (seasonRows.length > 0) {
      console.log(`  Inserted season "${seasonName}"`)
    } else {
      console.log(`  Season "${seasonName}" already exists`)
    }

    // League translations (upsert on league_id, locale)
    const translations = [
      { locale: 'es', name: league.name },
      { locale: 'en', name: league.name },
      { locale: 'pt', name: league.name },
    ]

    for (const t of translations) {
      await client.query(
        `INSERT INTO league_translations (league_id, locale, name)
         VALUES ($1, $2, $3)
         ON CONFLICT (league_id, locale) DO UPDATE SET name = EXCLUDED.name`,
        [leagueId, t.locale, t.name],
      )
    }
  }

  return leagueIds
}

// ---------------------------------------------------------------------------
// Seed: Teams + Players + Translations
// ---------------------------------------------------------------------------
async function seedTeams(
  client: PoolClient,
  leagueIds: Map<string, string>,
): Promise<{ teams: number; players: number }> {
  console.log('\n── Teams ──')
  let teamCount = 0
  let playerCount = 0

  const config = readJson<{
    leagues: Record<string, { teams_folder: string }>
  }>('_config.json')

  for (const [leagueKey, _leagueId] of leagueIds) {
    const teamsFolder = config.leagues[leagueKey].teams_folder
    const teamsDir = join(SEED_DIR, teamsFolder)

    const files = readdirSync(teamsDir).filter((f) => f.endsWith('.json')).sort()

    for (const file of files) {
      const team = readJson<{
        slug: string
        short_code: string
        founded: number
        stadium: string
        city: string
        logo_url: string
        translations: Record<string, { name: string; short_name: string }>
        players: Array<{
          slug: string
          name: string
          shirt_number: number
          position: string
          date_of_birth: string
          nationality: string
          height_cm: number
          weight_kg: number
        }>
      }>(join(teamsFolder, file))

      // Insert team (stadium_name is a text column, not FK)
      const { rows: teamRows } = await client.query(
        `INSERT INTO teams (slug, short_code, country_code, founded_year, stadium_name, logo_url)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [team.slug, team.short_code, 'AR', team.founded, team.stadium, team.logo_url],
      )

      let teamId: string
      if (teamRows.length > 0) {
        teamId = teamRows[0].id
        teamCount++
        console.log(`  Inserted team "${team.slug}"`)
      } else {
        const { rows } = await client.query(
          `SELECT id FROM teams WHERE slug = $1`,
          [team.slug],
        )
        teamId = rows[0].id
        console.log(`  Team "${team.slug}" already exists`)
      }

      // Team translations (upsert on team_id, locale)
      for (const [locale, t] of Object.entries(team.translations)) {
        await client.query(
          `INSERT INTO team_translations (team_id, locale, name, short_name)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (team_id, locale) DO UPDATE SET name = EXCLUDED.name, short_name = EXCLUDED.short_name`,
          [teamId, locale, t.name, t.short_name],
        )
      }

      // Players (upsert by slug)
      for (const p of team.players) {
        const { rows: playerRows } = await client.query(
          `INSERT INTO players (slug, team_id, name, shirt_number, position, date_of_birth, nationality, height_cm, weight_kg)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (slug) DO NOTHING
           RETURNING id`,
          [p.slug, teamId, p.name, p.shirt_number, p.position, p.date_of_birth, p.nationality, p.height_cm, p.weight_kg],
        )

        let playerId: string
        if (playerRows.length > 0) {
          playerId = playerRows[0].id
          playerCount++
        } else {
          const { rows } = await client.query(
            `SELECT id FROM players WHERE slug = $1`,
            [p.slug],
          )
          playerId = rows[0].id
        }

        // Player translations (upsert on player_id, locale)
        for (const locale of ['es', 'en', 'pt']) {
          await client.query(
            `INSERT INTO player_translations (player_id, locale, name)
             VALUES ($1, $2, $3)
             ON CONFLICT (player_id, locale) DO UPDATE SET name = EXCLUDED.name`,
            [playerId, locale, p.name],
          )
        }
      }
    }
  }

  console.log(`  Inserted ${teamCount} teams, ${playerCount} players`)
  return { teams: teamCount, players: playerCount }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('═══════════════════════════════════════════')
  console.log('  futbolytics — Seed Script (pg)')
  console.log('═══════════════════════════════════════════')

  const pool = new Pool({ connectionString: buildConnectionString() })
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    await seedStadiums(client)
    await seedReferees(client)
    await seedTvChannels(client)
    const leagueIds = await seedLeagues(client)
    const { teams, players } = await seedTeams(client, leagueIds)

    await client.query('COMMIT')

    console.log('\n═══════════════════════════════════════════')
    console.log('  Seed complete — all data committed')
    console.log(`  Teams: ${teams} | Players: ${players}`)
    console.log('═══════════════════════════════════════════')
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('\n✗ Seed failed — all changes rolled back')
    console.error(err)
    process.exit(1)
  } finally {
    client.release()
    await pool.end()
  }
}

main()
