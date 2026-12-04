import type { SourceName } from "../sources/types";

export const USER_AGENT =
	"FutbolyticsBot/1.0 (+https://github.com/nahueroldan/futbolytics)";

export class HttpError extends Error {
	constructor(
		readonly status: number | null,
		message: string,
		readonly url: string,
	) {
		super(message);
		this.name = "HttpError";
	}
}

export class SourceDisabledError extends Error {
	constructor(readonly source: string) {
		super(
			`fuente ${source} desactivada por SOURCE_${source.toUpperCase()}_ENABLED=false`,
		);
		this.name = "SourceDisabledError";
	}
}

export function isSourceEnabled(
	source: string,
	env: Record<string, string | undefined> = process.env,
): boolean {
	return env[`SOURCE_${source.toUpperCase()}_ENABLED`] !== "false";
}

export interface HttpClientOptions {
	fetchImpl?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	now?: () => number;
	random?: () => number;
	env?: Record<string, string | undefined>;
	timeoutMs?: number;
	minIntervalMs?: number;
	/** Esperas previas al 2.º y 3.º intento. */
	backoffMs?: number[];
	maxRetryAfterMs?: number;
}

const defaultSleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Cliente HTTP cortés: User-Agent honesto, timeout, reintentos solo ante
 * error de red / 5xx / 429, requests en serie con intervalo mínimo por host.
 * No envía origin/referer ni ningún header que simule ser otro cliente.
 */
export class HttpClient {
	private readonly fetchImpl: typeof fetch;
	private readonly sleep: (ms: number) => Promise<void>;
	private readonly now: () => number;
	private readonly random: () => number;
	private readonly env: Record<string, string | undefined>;
	private readonly timeoutMs: number;
	private readonly minIntervalMs: number;
	private readonly backoffMs: number[];
	private readonly maxRetryAfterMs: number;
	private readonly lastRequestAt = new Map<string, number>();
	private queue: Promise<unknown> = Promise.resolve();

	constructor(opts: HttpClientOptions = {}) {
		this.fetchImpl = opts.fetchImpl ?? fetch;
		this.sleep = opts.sleep ?? defaultSleep;
		this.now = opts.now ?? Date.now;
		this.random = opts.random ?? Math.random;
		this.env = opts.env ?? process.env;
		this.timeoutMs = opts.timeoutMs ?? 15_000;
		this.minIntervalMs = opts.minIntervalMs ?? 2_000;
		this.backoffMs = opts.backoffMs ?? [2_000, 8_000];
		this.maxRetryAfterMs = opts.maxRetryAfterMs ?? 60_000;
	}

	/**
	 * GET JSON de `url` para la fuente `source`. Serializa todos los requests.
	 * `retryOn429: false` corta ante un 429 sin reintentar (los 403 nunca se reintentan).
	 */
	getJson(
		source: SourceName,
		url: string,
		opts: { retryOn429?: boolean } = {},
	): Promise<unknown> {
		const run = () => this.getJsonInner(source, url, opts.retryOn429 ?? true);
		const result = this.queue.then(run, run);
		this.queue = result.catch(() => undefined);
		return result;
	}

	private async getJsonInner(
		source: SourceName,
		url: string,
		retryOn429: boolean,
	): Promise<unknown> {
		if (!isSourceEnabled(source, this.env))
			throw new SourceDisabledError(source);
		const maxAttempts = this.backoffMs.length + 1;
		let lastError: HttpError | undefined;
		for (let attempt = 1; attempt <= maxAttempts; attempt++) {
			let retryAfterMs: number | null = null;
			try {
				await this.throttle(url);
				const res = await this.fetchImpl(url, {
					headers: { "user-agent": USER_AGENT, accept: "application/json" },
					signal: AbortSignal.timeout(this.timeoutMs),
				});
				if (res.ok) {
					try {
						return await res.json();
					} catch {
						throw new HttpError(
							res.status,
							`respuesta no es JSON: ${url}`,
							url,
						);
					}
				}
				const error = new HttpError(
					res.status,
					`HTTP ${res.status}: ${url}`,
					url,
				);
				const retryable =
					(res.status === 429 && retryOn429) || res.status >= 500;
				if (!retryable) throw error; // 4xx: nunca se reintenta
				retryAfterMs = parseRetryAfter(res.headers.get("retry-after"));
				lastError = error;
			} catch (e) {
				if (
					e instanceof HttpError &&
					!((e.status === 429 && retryOn429) || (e.status ?? 0) >= 500)
				) {
					throw e;
				}
				if (e instanceof HttpError) {
					lastError = e;
				} else {
					lastError = new HttpError(
						null,
						`error de red: ${(e as Error).message}`,
						url,
					);
				}
			}
			if (attempt < maxAttempts) {
				const base = this.backoffMs[attempt - 1];
				const wait = Math.min(
					Math.max(base, retryAfterMs ?? 0),
					Math.max(base, this.maxRetryAfterMs),
				);
				await this.sleep(wait + Math.floor(this.random() * 500));
			}
		}
		throw lastError ?? new HttpError(null, `sin respuesta: ${url}`, url);
	}

	/** Garantiza >= minIntervalMs entre requests al mismo host. */
	private async throttle(url: string): Promise<void> {
		const host = new URL(url).host;
		const last = this.lastRequestAt.get(host);
		if (last !== undefined) {
			const wait = last + this.minIntervalMs - this.now();
			if (wait > 0) await this.sleep(wait);
		}
		this.lastRequestAt.set(host, this.now());
	}
}

function parseRetryAfter(value: string | null): number | null {
	if (!value) return null;
	const secs = Number(value);
	if (Number.isFinite(secs)) return Math.max(0, secs) * 1000;
	const date = Date.parse(value);
	if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
	return null;
}
