export async function withRetry<T>(
	name: string,
	fn: () => Promise<T>,
	maxRetries = 3,
	baseDelayMs = 30000,
): Promise<T> {
	let lastError: Error | undefined;
	for (let attempt = 1; attempt <= maxRetries; attempt++) {
		try {
			console.log(`  [${name}] attempt ${attempt}/${maxRetries}`);
			return await fn();
		} catch (error) {
			lastError = error as Error;
			if (attempt < maxRetries) {
				const delay = baseDelayMs * 2 ** (attempt - 1);
				console.log(
					`  [${name}] retry in ${delay / 1000}s: ${lastError.message}`,
				);
				await new Promise((r) => setTimeout(r, delay));
			}
		}
	}
	throw lastError;
}

export async function fetchJson<T>(url: string): Promise<T> {
	const res = await fetch(url, {
		headers: {
			accept: "*/*",
			origin: "https://www.promiedos.com.ar",
			referer: "https://www.promiedos.com.ar/",
			"x-ver": "1.11.7.5",
		},
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
	return res.json() as Promise<T>;
}
