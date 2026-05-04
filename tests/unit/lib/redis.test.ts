import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSmembers = vi.fn();
const mockDel = vi.fn();

vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.upstash.io");
vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");

vi.mock("@upstash/redis", () => {
	return {
		Redis: class MockRedis {
			get = vi.fn();
			set = vi.fn();
			sadd = vi.fn();
			smembers = mockSmembers;
			del = mockDel;
		},
	};
});

describe("lib/redis", () => {
	beforeEach(() => {
		mockSmembers.mockReset();
		mockDel.mockReset();
	});
	describe("isRedisConfigured", () => {
		it("returns true when both env vars are set", async () => {
			const { isRedisConfigured } = await import("@/lib/redis");
			expect(isRedisConfigured()).toBe(true);
		});
	});

	describe("invalidateCache", () => {
		it("deletes all tracked keys and the SET itself", async () => {
			mockSmembers.mockResolvedValue(["key1", "key2", "key3"]);
			mockDel.mockResolvedValue(3);

			const { invalidateCache } = await import("@/lib/redis");
			await invalidateCache("leagues");

			expect(mockSmembers).toHaveBeenCalledWith("cache:leagues");
			expect(mockDel).toHaveBeenCalledWith("key1", "key2", "key3");
			expect(mockDel).toHaveBeenCalledWith("cache:leagues");
		});

		it("does nothing when no keys are tracked", async () => {
			mockSmembers.mockResolvedValue([]);

			const { invalidateCache } = await import("@/lib/redis");
			await invalidateCache("teams");

			expect(mockSmembers).toHaveBeenCalledWith("cache:teams");
			expect(mockDel).not.toHaveBeenCalled();
		});

		it("degrades gracefully when Redis throws", async () => {
			mockSmembers.mockRejectedValue(new Error("Redis down"));

			const { invalidateCache } = await import("@/lib/redis");
			await expect(invalidateCache("leagues")).resolves.toBeUndefined();
		});
	});
});
