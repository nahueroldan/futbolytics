import { describe, expect, it } from "vitest";
import {
	FAVORITE_KEY,
	parseFavorite,
	readFavorite,
	writeFavorite,
} from "@/lib/favorites";
import { nextTheme, readTheme, THEME_KEY, writeTheme } from "@/lib/theme";

function mockStorage(initial: Record<string, string> = {}) {
	const data = new Map(Object.entries(initial));
	return {
		data,
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k),
	};
}

const throwing = {
	getItem: () => {
		throw new Error("bloqueado");
	},
	setItem: () => {
		throw new Error("bloqueado");
	},
	removeItem: () => {
		throw new Error("bloqueado");
	},
};

describe("favorito", () => {
	it("guarda y lee el slug", () => {
		const s = mockStorage();
		expect(writeFavorite(s, "boca-juniors")).toBe(true);
		expect(s.data.get(FAVORITE_KEY)).toBe("boca-juniors");
		expect(readFavorite(s)).toBe("boca-juniors");
	});
	it("null quita el favorito", () => {
		const s = mockStorage({ [FAVORITE_KEY]: "river-plate" });
		expect(writeFavorite(s, null)).toBe(true);
		expect(readFavorite(s)).toBeNull();
	});
	it("vacio o sin storage devuelve null", () => {
		expect(readFavorite(mockStorage())).toBeNull();
		expect(readFavorite(null)).toBeNull();
	});
	it("descarta valores corruptos", () => {
		expect(parseFavorite("<script>")).toBeNull();
		expect(parseFavorite("Boca Juniors")).toBeNull();
		expect(readFavorite(mockStorage({ [FAVORITE_KEY]: "../x" }))).toBeNull();
	});
	it("no guarda un slug invalido", () => {
		const s = mockStorage();
		writeFavorite(s, "no valido!");
		expect(s.data.has(FAVORITE_KEY)).toBe(false);
	});
	it("si localStorage lanza, no rompe", () => {
		expect(readFavorite(throwing)).toBeNull();
		expect(writeFavorite(throwing, "boca-juniors")).toBe(false);
		expect(writeFavorite(null, "boca-juniors")).toBe(false);
	});
});

describe("tema", () => {
	it("por defecto es system", () => {
		expect(readTheme(mockStorage())).toBe("system");
		expect(readTheme(mockStorage({ [THEME_KEY]: "rojo" }))).toBe("system");
		expect(readTheme(throwing)).toBe("system");
	});
	it("guarda claro y oscuro; system borra la preferencia", () => {
		const s = mockStorage();
		writeTheme(s, "dark");
		expect(readTheme(s)).toBe("dark");
		writeTheme(s, "light");
		expect(readTheme(s)).toBe("light");
		writeTheme(s, "system");
		expect(s.data.has(THEME_KEY)).toBe(false);
	});
	it("cicla system, light, dark", () => {
		expect(nextTheme("system")).toBe("light");
		expect(nextTheme("light")).toBe("dark");
		expect(nextTheme("dark")).toBe("system");
	});
});
