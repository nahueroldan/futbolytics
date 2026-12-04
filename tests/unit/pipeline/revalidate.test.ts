import { describe, expect, it, vi } from "vitest";
import { notifyRevalidate } from "../../../scripts/pipeline/revalidate";

const env = { REVALIDATE_SECRET: "s3", SITE_URL: "https://sitio.test/" };
const ok = () => new Response("{}", { status: 200 });
const change = { competition: "ar/liga-profesional", inserted: 0, updated: 0 };

function setup(...responses: Array<Response | Error>) {
	const queue = [...responses];
	const calls = vi.fn(async (_url: string, _init: RequestInit) => {
		const r = queue.shift() ?? ok();
		if (r instanceof Error) throw r;
		return r;
	});
	return { fetchImpl: calls as unknown as typeof fetch, calls };
}

describe("notifyRevalidate", () => {
	it("manda comp:<clave> y teams (hubo partidos nuevos) con el secreto", async () => {
		const { fetchImpl, calls } = setup();
		const warnings: string[] = [];
		await notifyRevalidate({ env, fetchImpl }, warnings, {
			...change,
			inserted: 2,
			updated: 1,
		});
		expect(calls).toHaveBeenCalledTimes(1);
		const [url, init] = calls.mock.calls[0];
		expect(url).toBe("https://sitio.test/api/revalidate");
		expect(init.method).toBe("POST");
		expect(init.headers).toMatchObject({
			"x-revalidate-secret": "s3",
			"content-type": "application/json",
		});
		expect(JSON.parse(init.body as string)).toEqual({
			tags: ["comp:ar/liga-profesional", "teams"],
		});
		expect(warnings).toEqual([]);
	});

	it("solo actualizaciones: no incluye teams", async () => {
		const { fetchImpl, calls } = setup();
		await notifyRevalidate({ env, fetchImpl }, [], { ...change, updated: 3 });
		expect(JSON.parse(calls.mock.calls[0][1].body as string)).toEqual({
			tags: ["comp:ar/liga-profesional"],
		});
	});

	it("no llama si no hubo cambios o falta la configuracion", async () => {
		const { fetchImpl, calls } = setup();
		await notifyRevalidate({ env, fetchImpl }, [], change);
		await notifyRevalidate({ env: {}, fetchImpl }, [], {
			...change,
			updated: 1,
		});
		await notifyRevalidate({ env: { SITE_URL: "https://x" }, fetchImpl }, [], {
			...change,
			updated: 1,
		});
		expect(calls).not.toHaveBeenCalled();
	});

	it("si el sitio rechaza el body, reintenta UNA vez sin body", async () => {
		const { fetchImpl, calls } = setup(new Response("", { status: 400 }), ok());
		const warnings: string[] = [];
		await notifyRevalidate({ env, fetchImpl }, warnings, {
			...change,
			inserted: 1,
		});
		expect(calls).toHaveBeenCalledTimes(2);
		const retry = calls.mock.calls[1][1];
		expect(retry.body).toBeUndefined();
		expect(retry.headers).toEqual({ "x-revalidate-secret": "s3" });
		expect(warnings).toEqual([]);
	});

	it("si el reintento tambien falla deja un warning y no lanza", async () => {
		const { fetchImpl, calls } = setup(
			new Response("", { status: 500 }),
			new Response("", { status: 502 }),
		);
		const warnings: string[] = [];
		await notifyRevalidate({ env, fetchImpl }, warnings, {
			...change,
			inserted: 1,
		});
		expect(calls).toHaveBeenCalledTimes(2);
		expect(warnings).toEqual(["revalidate: HTTP 500 con tags y 502 sin body"]);
	});

	it("401 no se reintenta", async () => {
		const { fetchImpl, calls } = setup(new Response("", { status: 401 }));
		const warnings: string[] = [];
		await notifyRevalidate({ env, fetchImpl }, warnings, {
			...change,
			inserted: 1,
		});
		expect(calls).toHaveBeenCalledTimes(1);
		expect(warnings).toEqual(["revalidate: HTTP 401"]);
	});

	it("un error de red deja un warning", async () => {
		const { fetchImpl } = setup(new Error("ECONNRESET"));
		const warnings: string[] = [];
		await notifyRevalidate({ env, fetchImpl }, warnings, {
			...change,
			updated: 1,
		});
		expect(warnings).toEqual(["revalidate: ECONNRESET"]);
	});
});
