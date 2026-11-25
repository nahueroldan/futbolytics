import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryMock, revalidatePathMock } = vi.hoisted(() => ({
	queryMock: vi.fn(),
	revalidatePathMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ query: queryMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

import { app } from "@/api";

describe("GET /api/health", () => {
	beforeEach(() => vi.clearAllMocks());

	it("reports db up when select 1 succeeds", async () => {
		queryMock.mockResolvedValue({ data: [{ "?column?": 1 }], error: null });
		const res = await app.request("/api/health");
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: "ok", db: "up" });
		expect(queryMock).toHaveBeenCalledWith("select 1");
	});

	it("reports db down without leaking the error", async () => {
		queryMock.mockResolvedValue({
			data: null,
			error: new Error("connect ECONNREFUSED postgres://user:secret@host/db"),
		});
		const res = await app.request("/api/health");
		expect(res.status).toBe(503);
		const text = await res.text();
		expect(JSON.parse(text)).toEqual({ status: "error", db: "down" });
		expect(text).not.toContain("secret");
	});
});

describe("POST /api/revalidate", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubEnv("REVALIDATE_SECRET", "s3cret");
	});

	it("revalidates with the correct secret", async () => {
		const res = await app.request("/api/revalidate", {
			method: "POST",
			headers: { "x-revalidate-secret": "s3cret" },
		});
		expect(res.status).toBe(200);
		expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
	});

	it("rejects an incorrect secret", async () => {
		const res = await app.request("/api/revalidate", {
			method: "POST",
			headers: { "x-revalidate-secret": "nope" },
		});
		expect(res.status).toBe(401);
		expect(revalidatePathMock).not.toHaveBeenCalled();
	});

	it("rejects a missing header", async () => {
		const res = await app.request("/api/revalidate", { method: "POST" });
		expect(res.status).toBe(401);
		expect(revalidatePathMock).not.toHaveBeenCalled();
	});

	it("rejects everything when REVALIDATE_SECRET is not configured", async () => {
		vi.stubEnv("REVALIDATE_SECRET", "");
		const res = await app.request("/api/revalidate", {
			method: "POST",
			headers: { "x-revalidate-secret": "" },
		});
		expect(res.status).toBe(401);
		expect(revalidatePathMock).not.toHaveBeenCalled();
	});
});
