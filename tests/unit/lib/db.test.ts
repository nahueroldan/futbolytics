import { describe, expect, it, vi } from "vitest";

vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test.supabase.co");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-anon-key");

vi.mock("@supabase/supabase-js", () => ({
	createClient: vi.fn(() => ({
		from: vi.fn().mockReturnThis(),
		select: vi.fn(),
	})),
}));

describe("lib/db", () => {
	it("creates client with correct env vars", async () => {
		const { createClient } = await import("@supabase/supabase-js");
		// Import after env vars are set — module initializes with them
		const { getSupabase } = await import("@/lib/db");

		const client = getSupabase();
		expect(client).toBeDefined();
		expect(createClient).toHaveBeenCalledWith(
			"https://test.supabase.co",
			"test-anon-key",
		);
	});

	it("returns the same singleton instance on repeated calls", async () => {
		const { getSupabase } = await import("@/lib/db");
		const client1 = getSupabase();
		const client2 = getSupabase();
		expect(client1).toBe(client2);
	});

	it("proxy supabase delegates property access to getSupabase()", async () => {
		const { supabase } = await import("@/lib/db");
		// The proxy intercepts property access and calls getSupabase()
		expect(() => supabase.from("teams")).not.toThrow();
	});
});
