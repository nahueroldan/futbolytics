import { describe, expect, it } from "vitest";
import {
	HttpClient,
	HttpError,
	isSourceEnabled,
	SourceDisabledError,
	USER_AGENT,
} from "../../../scripts/pipeline/lib/http";

function setup(
	responses: Array<Response | Error>,
	env: Record<string, string> = {},
) {
	const calls: Array<{
		url: string;
		headers: Record<string, string>;
		at: number;
	}> = [];
	const sleeps: number[] = [];
	let clock = 1_000_000;
	let i = 0;
	const client = new HttpClient({
		fetchImpl: (async (url: string, init?: RequestInit) => {
			calls.push({
				url,
				headers: init?.headers as Record<string, string>,
				at: clock,
			});
			const r = responses[Math.min(i++, responses.length - 1)];
			if (r instanceof Error) throw r;
			return r.clone();
		}) as unknown as typeof fetch,
		sleep: async (ms) => {
			sleeps.push(ms);
			clock += ms;
		},
		now: () => clock,
		random: () => 0,
		env,
	});
	return { client, calls, sleeps };
}

const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
const status = (s: number, headers: Record<string, string> = {}) =>
	new Response("x", { status: s, headers });
const URL_A = "https://example.test/a";

describe("http", () => {
	it("envia User-Agent honesto y nunca origin/referer/x-ver", async () => {
		const { client, calls } = setup([ok()]);
		await client.getJson("espn", URL_A);
		const h = Object.keys(calls[0].headers).map((k) => k.toLowerCase());
		expect(calls[0].headers["user-agent"]).toBe(USER_AGENT);
		expect(USER_AGENT).toContain("FutbolyticsBot/1.0");
		expect(h).not.toContain("origin");
		expect(h).not.toContain("referer");
		expect(h).not.toContain("x-ver");
	});

	it("500 reintenta con backoff 2s y 8s y termina OK", async () => {
		const { client, calls, sleeps } = setup([status(500), status(503), ok()]);
		await expect(client.getJson("espn", URL_A)).resolves.toEqual({ ok: true });
		expect(calls).toHaveLength(3);
		expect(sleeps).toEqual([2000, 8000]);
	});

	it("3 intentos fallidos: lanza el ultimo error", async () => {
		const { client, calls } = setup([status(500)]);
		await expect(client.getJson("espn", URL_A)).rejects.toMatchObject({
			status: 500,
		});
		expect(calls).toHaveLength(3);
	});

	it("retryOn429: false corta ante 429 sin reintentar ni dormir", async () => {
		const { client, calls, sleeps } = setup([status(429), ok()]);
		await expect(
			client.getJson("espn", URL_A, { retryOn429: false }),
		).rejects.toMatchObject({ status: 429 });
		expect(calls).toHaveLength(1);
		expect(sleeps).toEqual([]);
	});

	it("retryOn429: false sigue reintentando los 5xx", async () => {
		const { client, calls } = setup([status(503), ok()]);
		await expect(
			client.getJson("espn", URL_A, { retryOn429: false }),
		).resolves.toEqual({ ok: true });
		expect(calls).toHaveLength(2);
	});

	it("429 respeta Retry-After (hasta 60s)", async () => {
		const { client, sleeps } = setup([
			status(429, { "retry-after": "30" }),
			ok(),
		]);
		await client.getJson("espn", URL_A);
		expect(sleeps[0]).toBe(30_000);
		const big = setup([status(429, { "retry-after": "600" }), ok()]);
		await big.client.getJson("espn", URL_A);
		expect(big.sleeps[0]).toBe(60_000);
	});

	it("404 no reintenta", async () => {
		const { client, calls } = setup([status(404), ok()]);
		const err = (await client
			.getJson("espn", URL_A)
			.catch((e) => e)) as HttpError;
		expect(err).toBeInstanceOf(HttpError);
		expect(err.status).toBe(404);
		expect(calls).toHaveLength(1);
	});

	it("error de red reintenta", async () => {
		const { client, calls } = setup([new Error("ECONNRESET"), ok()]);
		await client.getJson("espn", URL_A);
		expect(calls).toHaveLength(2);
	});

	it("deja >= 2s entre requests al mismo host", async () => {
		const { client, calls } = setup([ok()]);
		await client.getJson("espn", URL_A);
		await client.getJson("espn", `${URL_A}2`);
		await client.getJson("espn", "https://otro.test/x");
		expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(2000);
		expect(calls[2].at - calls[1].at).toBe(0); // otro host: sin espera
	});

	it("kill switch: SOURCE_<X>_ENABLED=false no hace requests", async () => {
		const { client, calls } = setup([ok()], {
			SOURCE_PROMIEDOS_ENABLED: "false",
		});
		await expect(client.getJson("promiedos", URL_A)).rejects.toBeInstanceOf(
			SourceDisabledError,
		);
		expect(calls).toHaveLength(0);
		await expect(client.getJson("espn", URL_A)).resolves.toBeDefined();
		expect(isSourceEnabled("espn", { SOURCE_ESPN_ENABLED: "false" })).toBe(
			false,
		);
		expect(isSourceEnabled("espn", {})).toBe(true);
	});
});
