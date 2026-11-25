/**
 * Descarga los escudos de db/seeds/crest_sources.json y deja versiones
 * optimizadas (webp con transparencia) en public/crests/<slug>.webp.
 *
 * Reglas de cortesia: User-Agent honesto, /robots.txt respetado antes de pedir
 * un dominio, una request a la vez con pausa >= 2 s por host, y si el sitio
 * responde 403/429/vacio se corta sin insistir ni cambiar de User-Agent.
 *
 * Los originales se guardan SOLO fuera del repo (CRESTS_SRC_DIR, por defecto
 * <tmp>/futbolytics-crests-src) y se reutilizan si ya estan descargados.
 *
 *   npm run crests:build            # todos
 *   npm run crests:build -- --only river-plate,boca-juniors
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

const USER_AGENT =
	"FutbolyticsBot/1.0 (+https://github.com/nahueroldan/futbolytics)";
const PAUSE_MS = 2000;
const MAX_HEIGHT = 192;
const MAX_WIDTH = 192;
const WEBP_QUALITY = 85;

const ROOT = path.resolve(__dirname, "../..");
const SOURCES = path.join(ROOT, "db/seeds/crest_sources.json");
const OUT_DIR = path.join(ROOT, "public/crests");
const SRC_DIR =
	process.env.CRESTS_SRC_DIR ?? path.join(tmpdir(), "futbolytics-crests-src");

type CrestSource = { url: string; source: string; page?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Evalua si robots.txt (grupo "*") bloquea `pathname`. Soporta Disallow/Allow por prefijo. */
export function isAllowedByRobots(robots: string, pathname: string): boolean {
	let applies = false;
	let best: { len: number; allow: boolean } | null = null;
	for (const raw of robots.split(/\r?\n/)) {
		const line = raw.replace(/#.*/, "").trim();
		const idx = line.indexOf(":");
		if (idx < 0) continue;
		const key = line.slice(0, idx).trim().toLowerCase();
		const value = line.slice(idx + 1).trim();
		if (key === "user-agent") {
			applies = value === "*";
		} else if (applies && (key === "disallow" || key === "allow") && value) {
			if (pathname.startsWith(value) && (!best || value.length >= best.len)) {
				best = { len: value.length, allow: key === "allow" };
			}
		}
	}
	return best ? best.allow : true;
}

const lastRequest = new Map<string, number>();
async function politeFetch(url: string): Promise<Response> {
	const host = new URL(url).host;
	const wait = (lastRequest.get(host) ?? 0) + PAUSE_MS - Date.now();
	if (wait > 0) await sleep(wait);
	const res = await fetch(url, {
		headers: { "User-Agent": USER_AGENT },
		signal: AbortSignal.timeout(30_000),
	});
	lastRequest.set(host, Date.now());
	return res;
}

const robotsCache = new Map<string, string | null>();
async function assertAllowed(url: string): Promise<void> {
	const { origin, pathname } = new URL(url);
	if (!robotsCache.has(origin)) {
		const res = await politeFetch(`${origin}/robots.txt`);
		// 404 = sin restricciones; cualquier otro no-200 se trata como bloqueo.
		robotsCache.set(
			origin,
			res.status === 404 ? "" : res.ok ? await res.text() : null,
		);
	}
	const robots = robotsCache.get(origin);
	if (robots === null || robots === undefined)
		throw new Error(`robots.txt de ${origin} no disponible: no se pide nada`);
	if (!isAllowedByRobots(robots, pathname))
		throw new Error(`robots.txt de ${origin} bloquea ${pathname}`);
}

async function download(slug: string, url: string): Promise<Buffer> {
	const ext = path.extname(new URL(url).pathname) || ".png";
	const file = path.join(SRC_DIR, `${slug}${ext}`);
	if (existsSync(file)) return readFile(file);
	await assertAllowed(url);
	const res = await politeFetch(url);
	if (res.status === 403 || res.status === 429)
		throw new Error(`${url} respondio ${res.status}: se corta sin insistir`);
	if (!res.ok) throw new Error(`${url} respondio ${res.status}`);
	const buf = Buffer.from(await res.arrayBuffer());
	if (buf.length === 0) throw new Error(`${url} respondio vacio`);
	await writeFile(file, buf);
	return buf;
}

async function optimize(input: Buffer): Promise<Buffer> {
	return sharp(input)
		.ensureAlpha()
		.trim({ threshold: 5 }) // saca margenes transparentes para unificar el tamano visual
		.resize({
			width: MAX_WIDTH,
			height: MAX_HEIGHT,
			fit: "inside",
			withoutEnlargement: true,
		})
		.webp({ quality: WEBP_QUALITY, effort: 6, alphaQuality: 90 })
		.toBuffer();
}

async function main() {
	const onlyArg = process.argv.find((a) => a.startsWith("--only="));
	const onlyIdx = process.argv.indexOf("--only");
	const only = (
		onlyArg ? onlyArg.slice(7) : onlyIdx > 0 ? process.argv[onlyIdx + 1] : ""
	)
		.split(",")
		.filter(Boolean);

	const { crests } = JSON.parse(await readFile(SOURCES, "utf8")) as {
		crests: Record<string, CrestSource>;
	};
	await mkdir(SRC_DIR, { recursive: true });
	await mkdir(OUT_DIR, { recursive: true });

	let total = 0;
	for (const [slug, { url }] of Object.entries(crests)) {
		if (only.length && !only.includes(slug)) continue;
		const out = await optimize(await download(slug, url));
		await writeFile(path.join(OUT_DIR, `${slug}.webp`), out);
		total += out.length;
		console.log(`${slug}.webp ${(out.length / 1024).toFixed(1)} KB`);
	}
	console.log(
		`Total: ${(total / 1024).toFixed(1)} KB (originales en ${SRC_DIR})`,
	);
}

if (require.main === module) {
	main().catch((e) => {
		console.error(e instanceof Error ? e.message : e);
		process.exit(1);
	});
}
