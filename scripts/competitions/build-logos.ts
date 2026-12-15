/**
 * Descarga el logo de cada competencia de db/seeds/competition_sources.json y
 * deja una version optimizada (webp con transparencia, alto 160 px) en
 * public/competitions/<id>.webp.
 *
 * Reglas de cortesia (las mismas que los escudos): User-Agent honesto,
 * /robots.txt primero, pausa >= 2 s entre requests, sin reintentos ante 403/429.
 * Los originales se guardan fuera del repo (COMPETITIONS_SRC_DIR).
 *
 * Una entrada con `darkUrl` genera tambien <id>-dark.webp (variante para fondos
 * oscuros). `--only id1,id2` regenera solo esas competencias.
 *
 *   npm run competitions:logos
 *   npm run competitions:logos -- --only conmebol-libertadores
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { isAllowedByRobots } from "../crests/build-crests";

const USER_AGENT =
	"FutbolyticsBot/1.0 (+https://github.com/nahueroldan/futbolytics)";
const PAUSE_MS = 2000;
const HEIGHT = 160;

const ROOT = path.resolve(__dirname, "../..");
const SOURCES = path.join(ROOT, "db/seeds/competition_sources.json");
const OUT_DIR = path.join(ROOT, "public/competitions");
const SRC_DIR =
	process.env.COMPETITIONS_SRC_DIR ??
	path.join(tmpdir(), "futbolytics-competitions-src");

type Source = {
	url: string;
	darkUrl?: string;
	source: string;
	page?: string;
	date?: string;
	note?: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<Response> {
	const res = await fetch(url, {
		headers: { "User-Agent": USER_AGENT },
		signal: AbortSignal.timeout(30_000),
	});
	await sleep(PAUSE_MS);
	return res;
}

async function download(id: string, url: string): Promise<Buffer> {
	const file = path.join(
		SRC_DIR,
		`${id}${path.extname(new URL(url).pathname)}`,
	);
	if (existsSync(file)) return readFile(file);
	const { origin, pathname } = new URL(url);
	const robotsRes = await get(`${origin}/robots.txt`);
	const robots =
		robotsRes.status === 404
			? ""
			: robotsRes.ok
				? await robotsRes.text()
				: null;
	if (robots === null) throw new Error(`robots.txt de ${origin} no disponible`);
	if (!isAllowedByRobots(robots, pathname))
		throw new Error(`robots.txt de ${origin} bloquea ${pathname}`);
	const res = await get(url);
	if (!res.ok)
		throw new Error(`${url} respondio ${res.status}: se corta sin insistir`);
	const buf = Buffer.from(await res.arrayBuffer());
	if (buf.length === 0) throw new Error(`${url} respondio vacio`);
	await writeFile(file, buf);
	return buf;
}

async function render(buf: Buffer, file: string) {
	const out = await sharp(buf)
		.ensureAlpha()
		.trim({ threshold: 5 })
		.resize({ height: HEIGHT, withoutEnlargement: true })
		.webp({ quality: 88, effort: 6, alphaQuality: 90 })
		.toBuffer();
	await writeFile(path.join(OUT_DIR, file), out);
	const meta = await sharp(out).metadata();
	console.log(
		`${file} ${meta.width}x${meta.height} ${(out.length / 1024).toFixed(1)} KB`,
	);
}

async function main() {
	const { competitions } = JSON.parse(await readFile(SOURCES, "utf8")) as {
		competitions: Record<string, Source>;
	};
	const onlyArg = process.argv.find((a) => a.startsWith("--only="));
	const only = onlyArg ? onlyArg.slice("--only=".length).split(",") : null;
	await mkdir(SRC_DIR, { recursive: true });
	await mkdir(OUT_DIR, { recursive: true });
	for (const [id, { url, darkUrl }] of Object.entries(competitions)) {
		if (only && !only.includes(id)) continue;
		await render(await download(id, url), `${id}.webp`);
		if (darkUrl)
			await render(await download(`${id}-dark`, darkUrl), `${id}-dark.webp`);
	}
}

main().catch((e) => {
	console.error(e instanceof Error ? e.message : e);
	process.exit(1);
});
