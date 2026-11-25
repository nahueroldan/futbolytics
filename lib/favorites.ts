import { readStored, writeStored } from "@/lib/storage";

export const FAVORITE_KEY = "futbolytics:favorite-team";
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Slug valido de equipo o null (descarta valores corruptos). */
export function parseFavorite(raw: string | null): string | null {
	return raw && SLUG_RE.test(raw) ? raw : null;
}

export function readFavorite(
	storage: Pick<Storage, "getItem"> | null | undefined,
): string | null {
	return parseFavorite(readStored(storage, FAVORITE_KEY));
}

export function writeFavorite(
	storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
	slug: string | null,
): boolean {
	return writeStored(
		storage,
		FAVORITE_KEY,
		slug === null ? null : parseFavorite(slug),
	);
}
