/**
 * Sustituto de `next/cache` para vitest (alias en vitest.config.ts y
 * vitest.integration.config.ts): sin servidor de Next, `unstable_cache` falla
 * ("incrementalCache missing"). Aca ejecuta la funcion directo y registra clave
 * y tags para poder verificarlos en los tests.
 */
export interface CacheCall {
	keyParts: string[];
	tags: string[];
	revalidate: number | false | undefined;
}

export const cacheCalls: CacheCall[] = [];

export function resetCacheStub(): void {
	cacheCalls.length = 0;
}

export function unstable_cache<A extends unknown[], R>(
	fn: (...args: A) => Promise<R>,
	keyParts?: string[],
	options?: { tags?: string[]; revalidate?: number | false },
): (...args: A) => Promise<R> {
	return (...args: A) => {
		cacheCalls.push({
			keyParts: keyParts ?? [],
			tags: options?.tags ?? [],
			revalidate: options?.revalidate,
		});
		return fn(...args);
	};
}

export function revalidateTag(): void {}

export function revalidatePath(): void {}
