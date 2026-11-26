/**
 * Genera los logos optimizados del sitio a partir de los originales (blancos
 * sobre transparente, con mucho margen). Los originales NO viven en el repo:
 * se leen de LOGOS_SRC_DIR (por defecto <tmp>/futbolytics-logos-src) y hay que
 * dejar ahi `logo-large.png` (palabra + pelota).
 *
 *   npx tsx scripts/build-logos.ts
 *
 * Salidas:
 *   public/logos/futbolytics-logo.webp  horizontal recortado (para la barra de marca)
 *   public/logos/futbolytics-ball.webp  solo la pelota (pie de pagina)
 *   public/og/futbolytics-og.png        imagen Open Graph 1200x630
 *   app/icon.png, app/apple-icon.png    favicon e icono de app (pelota sobre verde de marca)
 *
 * No usar `logo-short.png`: trae una marca de agua de un generador de IA.
 */
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(__dirname, "..");
const SRC =
	process.env.LOGOS_SRC_DIR ?? path.join(tmpdir(), "futbolytics-logos-src");
const BRAND = "#062a1c";

async function main() {
	await mkdir(path.join(ROOT, "public/logos"), { recursive: true });
	await mkdir(path.join(ROOT, "public/og"), { recursive: true });
	const large = path.join(SRC, "logo-large.png");

	// Recorte al contenido: sin margen transparente.
	const trimmed = await sharp(large).trim({ threshold: 10 }).png().toBuffer();
	const meta = await sharp(trimmed).metadata();
	const w = meta.width ?? 0;
	const h = meta.height ?? 0;
	console.log(`recortado: ${w}x${h}`);

	await sharp(trimmed)
		.resize({ width: 480 })
		.webp({ quality: 90, alphaQuality: 100, effort: 6 })
		.toFile(path.join(ROOT, "public/logos/futbolytics-logo.webp"));

	// La pelota ocupa el extremo izquierdo (alto completo, ancho ~ alto).
	const ball = await sharp(trimmed)
		.extract({ left: 0, top: 0, width: Math.min(w, h + 8), height: h })
		.trim({ threshold: 10 })
		.png()
		.toBuffer();
	const bm = await sharp(ball).metadata();
	const side = Math.max(bm.width ?? 0, bm.height ?? 0);
	const square = await sharp(ball)
		.extend({
			top: Math.floor((side - (bm.height ?? 0)) / 2),
			bottom: Math.ceil((side - (bm.height ?? 0)) / 2),
			left: Math.floor((side - (bm.width ?? 0)) / 2),
			right: Math.ceil((side - (bm.width ?? 0)) / 2),
			background: { r: 0, g: 0, b: 0, alpha: 0 },
		})
		.png()
		.toBuffer();

	await sharp(square)
		.resize(160, 160)
		.webp({ quality: 90, alphaQuality: 100, effort: 6 })
		.toFile(path.join(ROOT, "public/logos/futbolytics-ball.webp"));

	const tile = async (size: number, inner: number, radius: number) => {
		const bg = Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${BRAND}"/></svg>`,
		);
		const fg = await sharp(square).resize(inner, inner).png().toBuffer();
		return sharp(bg)
			.composite([{ input: fg, gravity: "centre" }])
			.png({ palette: true, compressionLevel: 9 })
			.toBuffer();
	};
	await sharp(await tile(256, 180, 56)).toFile(path.join(ROOT, "app/icon.png"));
	await sharp(await tile(180, 126, 0)).toFile(
		path.join(ROOT, "app/apple-icon.png"),
	);

	// Open Graph: palabra centrada sobre el verde de marca.
	const word = await sharp(trimmed).resize({ width: 880 }).png().toBuffer();
	await sharp({
		create: { width: 1200, height: 630, channels: 4, background: BRAND },
	})
		.composite([{ input: word, gravity: "centre" }])
		.png({ palette: true, compressionLevel: 9 })
		.toFile(path.join(ROOT, "public/og/futbolytics-og.png"));
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
