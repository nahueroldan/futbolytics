/**
 * Acceso seguro a localStorage: puede no existir, estar bloqueado o lanzar.
 * Las funciones reciben el `Storage` para poder probarlas con un mock.
 */

export function readStored(
	storage: Pick<Storage, "getItem"> | null | undefined,
	key: string,
): string | null {
	try {
		return storage?.getItem(key) ?? null;
	} catch {
		return null;
	}
}

/** Guarda `value`; con null borra la clave. Devuelve false si fallo. */
export function writeStored(
	storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
	key: string,
	value: string | null,
): boolean {
	try {
		if (!storage) return false;
		if (value === null) storage.removeItem(key);
		else storage.setItem(key, value);
		return true;
	} catch {
		return false;
	}
}

export function browserStorage(): Storage | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}
