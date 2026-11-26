import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { getAmbientSrc } from "@/lib/teams";
import {
	ambient,
	findInput,
	MAX_BYTES,
	SIZE,
} from "../../../scripts/crests/build-ambient";

const root = path.resolve(__dirname, "../../..");
const crests = readdirSync(path.join(root, "public/crests"))
	.filter((f) => f.endsWith(".webp"))
	.map((f) => f.slice(0, -5));

describe("texturas ambientales", () => {
	it("hay una por escudo, chica (< 4 KB) y cuadrada de 96 px", async () => {
		expect(crests.length).toBeGreaterThanOrEqual(30);
		for (const slug of crests) {
			const file = path.join(root, `public/crests/ambient/${slug}.webp`);
			expect(existsSync(file), slug).toBe(true);
			expect(statSync(file).size, slug).toBeLessThan(MAX_BYTES);
			const meta = await sharp(file).metadata();
			expect([meta.width, meta.height], slug).toEqual([SIZE, SIZE]);
		}
	});
	it("el script es reproducible: misma entrada, mismos bytes", async () => {
		const input = readFileSync(
			path.join(root, "public/crests/boca-juniors.webp"),
		);
		const a = await ambient(input);
		const b = await ambient(input);
		expect(a.equals(b)).toBe(true);
		expect(
			a.equals(
				readFileSync(
					path.join(root, "public/crests/ambient/boca-juniors.webp"),
				),
			),
		).toBe(true);
	});
	it("findInput cae a public/crests si CRESTS_SRC_DIR no existe", () => {
		expect(findInput("boca-juniors", "/no/existe")).toBe(
			path.join(root, "public/crests/boca-juniors.webp"),
		);
		expect(findInput("slug-inexistente", "/no/existe")).toBeNull();
	});
	it("getAmbientSrc solo con escudo", () => {
		expect(getAmbientSrc("boca-juniors")).toBe(
			"/crests/ambient/boca-juniors.webp",
		);
		expect(getAmbientSrc("nadie")).toBeNull();
		expect(getAmbientSrc(null)).toBeNull();
	});
});
