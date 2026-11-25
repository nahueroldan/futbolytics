"use client";

import { useCallback, useSyncExternalStore } from "react";
import { browserStorage } from "@/lib/storage";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
	listeners.add(cb);
	window.addEventListener("storage", cb);
	return () => {
		listeners.delete(cb);
		window.removeEventListener("storage", cb);
	};
}

/**
 * Valor de localStorage como store externo. En el servidor y en la hidratacion
 * devuelve `serverValue`, y recien despues de montar lee el valor real: no hay
 * mismatch de hidratacion. Cambios en otras pestanas se reflejan solos.
 */
export function useStored<T>(
	read: (storage: Storage | null) => T,
	write: (storage: Storage | null, value: T) => boolean,
	serverValue: T,
): [T, (value: T) => void] {
	const value = useSyncExternalStore(
		subscribe,
		() => read(browserStorage()),
		() => serverValue,
	);
	// Si localStorage falla, el valor no cambia: la UI queda coherente con lo guardado.
	const set = useCallback(
		(next: T) => {
			write(browserStorage(), next);
			for (const l of listeners) l();
		},
		[write],
	);
	return [value, set];
}
