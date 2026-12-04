import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryMock, revalidatePathMock, revalidateTagMock } = vi.hoisted(() => ({
	queryMock: vi.fn(),
	revalidatePathMock: vi.fn(),
	revalidateTagMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ query: queryMock }));
vi.mock("next/cache", () => ({
	revalidatePath: revalidatePathMock,
	revalidateTag: revalidateTagMock,
}));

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

	const post = (body?: string, secret = "s3cret") =>
		app.request("/api/revalidate", {
			method: "POST",
			headers: {
				"x-revalidate-secret": secret,
				...(body === undefined ? {} : { "content-type": "application/json" }),
			},
			body,
		});

	it("sin body invalida todo el sitio y no toca tags", async () => {
		const res = await post();
		expect(res.status).toBe(200);
		expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
		expect(revalidateTagMock).not.toHaveBeenCalled();
	});

	it("con tags validos llama revalidateTag por cada uno y no invalida todo", async () => {
		const res = await post(
			JSON.stringify({ tags: ["comp:ar/liga-profesional", "teams", "nope"] }),
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			revalidated: true,
			tags: ["comp:ar/liga-profesional", "teams"],
			ignored: 1,
		});
		expect(revalidateTagMock).toHaveBeenCalledTimes(2);
		expect(revalidateTagMock).toHaveBeenCalledWith("comp:ar/liga-profesional");
		expect(revalidateTagMock).toHaveBeenCalledWith("teams");
		expect(revalidatePathMock).not.toHaveBeenCalled();
	});

	it("body sin campo tags equivale a sin body (invalidacion global)", async () => {
		const res = await post("{}");
		expect(res.status).toBe(200);
		expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
	});

	it("rechaza con 400 JSON malformado o tags sin ninguno valido, sin invalidar nada", async () => {
		for (const body of [
			"{no json",
			'{"tags":["x"]}',
			'{"tags":[]}',
			'{"tags":"teams"}',
		]) {
			const res = await post(body);
			expect(res.status).toBe(400);
		}
		expect(revalidateTagMock).not.toHaveBeenCalled();
		expect(revalidatePathMock).not.toHaveBeenCalled();
	});

	it("con tags pero secreto incorrecto responde 401 sin invalidar", async () => {
		const res = await post(JSON.stringify({ tags: ["teams"] }), "nope");
		expect(res.status).toBe(401);
		expect(revalidateTagMock).not.toHaveBeenCalled();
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
