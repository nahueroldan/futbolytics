/**
 * Descarga los escudos de db/seeds/crest_sources.json (fuente primaria: PNG de
 * 500 px del CDN de ESPN por espnId; respaldo por club documentado en el JSON)
 * y deja dos versiones recortadas al contenido, con margen consistente y
 * transparencia: public/crests/<slug>.webp (<= 128 px, tablas y chips) y
 * public/crests/hd/<slug>.webp (<= 400 px, tarjetas grandes).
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
/** Lado maximo (alto y ancho) de cada salida, margen transparente incluido. */
export const SMALL_SIZE = 128;
export const HD_SIZE = 400;
/** Margen transparente alrededor del contenido, en % del lado maximo. */
export const MARGIN_PCT = 0.03;
/** Debajo de este lado (px, contenido recortado) el original se considera de baja resolucion. */
export const MIN_SOURCE_PX = 400;

const ROOT = path.resolve(__dirname, "../..");
const SOURCES = path.join(ROOT, "db/seeds/crest_sources.json");
const OUT_DIR = path.join(ROOT, "public/crests");
const HD_DIR = path.join(OUT_DIR, "hd");
const SRC_DIR =
	process.env.CRESTS_SRC_DIR ?? path.join(tmpdir(), "futbolytics-crests-src");

type CrestSource = {
	url: string;
	source: string;
	date?: string;
	page?: string;
	note?: string;
};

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

/** Rasteriza SVG a 1024 px (si el original es vectorial) y recorta al contenido. */
async function trimmed(input: Buffer): Promise<{ buf: Buffer; side: number }> {
	const isSvg = input.subarray(0, 512).toString("utf8").includes("<svg");
	const base = isSvg
		? sharp(input, { density: 300 }).resize(1024, 1024, { fit: "inside" })
		: sharp(input);
	const buf = await base
		.ensureAlpha()
		.png()
		.toBuffer()
		.then((b) => sharp(b).trim({ threshold: 5 }).png().toBuffer());
	const m = await sharp(buf).metadata();
	return { buf, side: Math.max(m.width ?? 0, m.height ?? 0) };
}

/**
 * Escudo recortado al contenido y centrado en un lienzo de a lo sumo
 * `size` x `size` con margen transparente fijo. Sin agrandar el original.
 */
export async function renderCrest(
	input: Buffer,
	size: number,
	lossless = true,
): Promise<{ out: Buffer; sourceSide: number }> {
	const { buf, side } = await trimmed(input);
	const margin = Math.max(1, Math.round(size * MARGIN_PCT));
	const inner = size - margin * 2;
	const fitted = await sharp(buf)
		.resize({
			width: inner,
			height: inner,
			fit: "inside",
			withoutEnlargement: true,
		})
		.extend({
			top: margin,
			bottom: margin,
			left: margin,
			right: margin,
			background: { r: 0, g: 0, b: 0, alpha: 0 },
		});
	const out = await fitted
		.webp(
			lossless
				? { lossless: true, effort: 6 }
				: { quality: 92, effort: 6, alphaQuality: 100 },
		)
		.toBuffer();
	return { out, sourceSide: side };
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
	await mkdir(HD_DIR, { recursive: true });

	let small = 0;
	let hd = 0;
	const low: string[] = [];
	for (const [slug, { url }] of Object.entries(crests)) {
		if (only.length && !only.includes(slug)) continue;
		const src = await download(slug, url);
		const s = await renderCrest(src, SMALL_SIZE);
		// HD: lossless si pesa poco; si no, calidad 92 con alfa sin perdida.
		let h = await renderCrest(src, HD_SIZE);
		if (h.out.length > 40 * 1024) h = await renderCrest(src, HD_SIZE, false);
		await writeFile(path.join(OUT_DIR, `${slug}.webp`), s.out);
		await writeFile(path.join(HD_DIR, `${slug}.webp`), h.out);
		small += s.out.length;
		hd += h.out.length;
		const flag = s.sourceSide < MIN_SOURCE_PX ? "  BAJA RESOLUCION" : "";
		if (flag) low.push(slug);
		console.log(
			`${slug.padEnd(26)} original ${s.sourceSide}px  chico ${(s.out.length / 1024).toFixed(1)} KB  hd ${(h.out.length / 1024).toFixed(1)} KB${flag}`,
		);
	}
	console.log(
		`Total chicos: ${(small / 1024).toFixed(1)} KB, hd: ${(hd / 1024).toFixed(1)} KB (originales en ${SRC_DIR})`,
	);
	if (low.length)
		console.log(`Baja resolucion (< ${MIN_SOURCE_PX}px): ${low.join(", ")}`);
}

if (require.main === module) {
	main().catch((e) => {
		console.error(e instanceof Error ? e.message : e);
		process.exit(1);
	});
}
