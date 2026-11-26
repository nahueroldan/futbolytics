import { describe, expect, it, vi } from "vitest";

// lib/i18n arrastra next-intl/navigation, que no carga fuera de Next.
vi.mock("@/lib/i18n", () => ({ locales: ["en", "es"], defaultLocale: "es" }));

import { joinPath, seoAlternates } from "@/lib/seo";

describe("seoAlternates", () => {
	it("home: canonical sin barra final y hreflang con x-default en es", () => {
		const a = seoAlternates("en", "");
		expect(a.canonical).toBe("/en");
		expect(a.languages).toEqual({
			en: "/en",
			es: "/es",
			"x-default": "/es",
		});
	});
	it("ruta anidada", () => {
		expect(seoAlternates("es", "/tablas/anual").canonical).toBe(
			"/es/tablas/anual",
		);
	});
});

describe("joinPath", () => {
	it("une segmentos opcionales", () => {
		expect(joinPath(undefined)).toBe("");
		expect(joinPath(["a", "b"])).toBe("/a/b");
		expect(joinPath("x", ["y"])).toBe("/x/y");
	});
});
