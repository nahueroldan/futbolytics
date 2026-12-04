import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import type {
	NormalizedFixture,
	NormalizedStanding,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import { applyMatchEvents, applySnapshot } from "../../scripts/pipeline/write";
import { seedMappings } from "../../scripts/seed-mappings";
import { EQUIPOS, PARTIDOS, ZONA } from "./datos";

/**
 * Carga la base de prueba E2E. Reutiliza lo que ya usan los tests de integracion:
 * db/seeds/lpf-phases.sql (liga, temporadas y fases), `seedMappings` (equipos) y
 * `applySnapshot` (la misma escritura que el pipeline real).
 *
 * Requiere `DATABASE_URL` EXPLICITA y local (localhost/127.0.0.1): nunca lee
 * .env.local y se niega a correr contra un host remoto (Neon).
 * Uso: DATABASE_URL=postgres://... npx tsx tests/e2e/seed.ts
 */
function urlLocal(): string {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error("DATABASE_URL requerida (base local de prueba)");
	const host = new URL(url).hostname;
	if (!["localhost", "127.0.0.1", "::1", "[::1]", ""].includes(host))
		throw new Error(
			`El seed E2E solo corre contra una base local, no contra "${host}"`,
		);
	return url;
}

function snapshot(): SourceSnapshot {
	const ext = (i: number) => EQUIPOS[i].espnId;
	const fixtures: NormalizedFixture[] = PARTIDOS.map((p, i) => ({
		externalId: `e2e-fx-${i}`,
		homeTeamExtId: ext(p.local),
		awayTeamExtId: ext(p.visitante),
		kickoffUtc: p.kickoffUtc,
		round: p.ronda,
		phaseHint: p.fase,
		status: p.resultado ? "finished" : "scheduled",
		homeScore: p.resultado?.[0] ?? null,
		awayScore: p.resultado?.[1] ?? null,
		...(p.eventos
			? {
					events: p.eventos.map((e, n) => ({
						externalId: `e2e-fx-${i}:${n}`,
						seq: n,
						type: e.tipo,
						teamExtId: ext(e.equipo === "local" ? p.local : p.visitante),
						minute: e.minuto,
						minuteExtra: e.extra ?? null,
						playerName: e.jugador,
						jersey: e.dorsal,
					})),
				}
			: {}),
	}));

	// Posiciones de la fase de zonas, calculadas desde los partidos terminados.
	const filas = EQUIPOS.map((_, i) => ({ i, pj: 0, pts: 0, gf: 0, gc: 0 }));
	for (const p of PARTIDOS) {
		if (p.fase !== "apertura" || !p.resultado) continue;
		const [h, a] = p.resultado;
		for (const [t, gf, gc] of [
			[p.local, h, a],
			[p.visitante, a, h],
		] as const) {
			const f = filas[t];
			f.pj++;
			f.gf += gf;
			f.gc += gc;
			f.pts += gf > gc ? 3 : gf === gc ? 1 : 0;
		}
	}
	const standings: NormalizedStanding[] = filas.map((f) => ({
		phaseHint: "apertura",
		group: ZONA(f.i),
		teamExtId: ext(f.i),
		position: null,
		played: f.pj,
		points: f.pts,
		won: null,
		drawn: null,
		lost: null,
		goalsFor: f.gf,
		goalsAgainst: f.gc,
	}));

	return {
		source: "espn",
		fetchedAt: new Date().toISOString(),
		fixtures,
		standings,
		relegation: [],
		warnings: [],
		raw: [{ synthetic: true, e2e: true }],
	};
}

async function seedE2E(pool: Pool): Promise<void> {
	await withTransaction(pool, async (c) => {
		await c.query(
			readFileSync(path.resolve("db/seeds/lpf-phases.sql"), "utf8"),
		);
		await seedMappings(c, { teams: EQUIPOS });
		const snap = snapshot();
		const { rows } = await c.query(
			`SELECT id FROM leagues WHERE scope = 'ar' AND slug = 'liga-profesional'`,
		);
		const leagueId = rows[0].id as string;
		const r = await applySnapshot(c, snap, {
			policy: "primary",
			seasonYear: 2026,
			leagueId,
		});
		await applyMatchEvents(c, snap, { seasonYear: 2026, leagueId });
		if (r.inserted !== PARTIDOS.length || r.skippedInvalid > 0)
			throw new Error(`seed E2E incompleto: ${JSON.stringify(r)}`);
	});
}

async function main() {
	const pool = new Pool({ connectionString: urlLocal(), max: 2 });
	try {
		await seedE2E(pool);
		console.log(
			`seed E2E ok: ${EQUIPOS.length} equipos, ${PARTIDOS.length} partidos`,
		);
	} finally {
		await pool.end();
	}
}

main().catch((e) => {
	console.error(e instanceof Error ? e.message : e);
	process.exit(1);
});
