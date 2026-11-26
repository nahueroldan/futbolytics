/**
 * Genera las texturas ambientales de las tarjetas versus: una version pequena
 * (96x96) y fuertemente desenfocada de cada escudo, en public/crests/ambient/<slug>.webp.
 * La tarjeta la amplia por CSS (sin `filter: blur` en runtime): como ya esta
 * difuminada, no se pixela al agrandarla.
 *
 * Entrada: el original de CRESTS_SRC_DIR (<slug>.png|jpg|webp|...) si existe, o
 * public/crests/<slug>.webp. La salida es deterministica (misma entrada, mismo archivo).
 *
 *   npm run crests:ambient
 *   npm run crests:ambient -- --only river-plate,boca-juniors
 */
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(__dirname, "../..");
const CRESTS_DIR = path.join(ROOT, "public/crests");
const OUT_DIR = path.join(CRESTS_DIR, "ambient");
const SRC_DIR =
	process.env.CRESTS_SRC_DIR ?? path.join(tmpdir(), "futbolytics-crests-src");

/** Lado del lienzo cuadrado de salida. */
export const SIZE = 96;
/** Lado maximo del escudo dentro del lienzo (deja margen para que el difuminado no se corte). */
export const INNER = 64;
/** Sigma del difuminado, sobre el lienzo de 96 px. */
export const BLUR_SIGMA = 9;
export const WEBP_QUALITY = 80;
/** Tope de peso por archivo. */
export const MAX_BYTES = 4096;

/** Original en CRESTS_SRC_DIR (cualquier extension de imagen) o, si no esta, el webp versionado. */
export function findInput(slug: string, srcDir = SRC_DIR): string | null {
	if (existsSync(srcDir)) {
		const hit = readdirSync(srcDir).find(
			(f) =>
				path.parse(f).name === slug && /\.(png|jpe?g|webp|gif|svg)$/i.test(f),
		);
		if (hit) return path.join(srcDir, hit);
	}
	const local = path.join(CRESTS_DIR, `${slug}.webp`);
	return existsSync(local) ? local : null;
}

export async function ambient(input: Buffer): Promise<Buffer> {
	const crest = await sharp(input)
		.ensureAlpha()
		.trim({ threshold: 5 })
		.resize({ width: INNER, height: INNER, fit: "inside" })
		.toBuffer();
	return sharp({
		create: {
			width: SIZE,
			height: SIZE,
			channels: 4,
			background: { r: 0, g: 0, b: 0, alpha: 0 },
		},
	})
		.composite([{ input: crest, gravity: "center" }])
		.blur(BLUR_SIGMA)
		.webp({ quality: WEBP_QUALITY, effort: 6, alphaQuality: 100 })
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
	const slugs = readdirSync(CRESTS_DIR)
		.filter((f) => f.endsWith(".webp"))
		.map((f) => f.slice(0, -5))
		.filter((s) => only.length === 0 || only.includes(s));
	await mkdir(OUT_DIR, { recursive: true });
	let total = 0;
	let failed = 0;
	for (const slug of slugs) {
		const input = findInput(slug);
		if (!input) {
			console.error(`${slug}: sin original ni webp`);
			failed++;
			continue;
		}
		const out = await ambient(await readFile(input));
		if (out.length > MAX_BYTES) {
			console.error(`${slug}: ${out.length} B supera ${MAX_BYTES} B`);
			failed++;
		}
		await writeFile(path.join(OUT_DIR, `${slug}.webp`), out);
		total += out.length;
		console.log(`${slug}.webp ${out.length} B`);
	}
	console.log(
		`Total: ${(total / 1024).toFixed(1)} KB en ${slugs.length} archivos`,
	);
	if (failed) process.exit(1);
}

if (require.main === module) {
	main().catch((e) => {
		console.error(e instanceof Error ? e.message : e);
		process.exit(1);
	});
}
