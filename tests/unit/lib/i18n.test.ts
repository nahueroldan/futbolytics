import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/routing", () => ({
	defineRouting: vi.fn((config: unknown) => config),
}));

vi.mock("next-intl/navigation", () => ({
	createNavigation: vi.fn(() => ({
		Link: "Link",
		redirect: "redirect",
		usePathname: "usePathname",
		useRouter: "useRouter",
	})),
}));

describe("lib/i18n", () => {
	it("exports locales array with en and es", async () => {
		const { locales } = await import("@/lib/i18n");
		expect(locales).toEqual(["en", "es"]);
	});

	it("exports defaultLocale as 'es'", async () => {
		const { defaultLocale } = await import("@/lib/i18n");
		expect(defaultLocale).toBe("es");
	});

	it("exports routing configuration", async () => {
		const { routing } = await import("@/lib/i18n");
		expect(routing).toBeDefined();
		expect(routing).toHaveProperty("locales");
		expect(routing).toHaveProperty("defaultLocale");
		expect(routing).toHaveProperty("localePrefix");
	});

	it("exports navigation utilities", async () => {
		const { Link, redirect, usePathname, useRouter } = await import(
			"@/lib/i18n"
		);
		expect(Link).toBeDefined();
		expect(redirect).toBeDefined();
		expect(usePathname).toBeDefined();
		expect(useRouter).toBeDefined();
	});
});
