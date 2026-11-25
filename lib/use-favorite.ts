"use client";

import { readFavorite, writeFavorite } from "@/lib/favorites";
import { useStored } from "@/lib/use-stored";

/** Slug del equipo favorito (null hasta montar o si no hay) y su setter. */
export function useFavorite() {
	return useStored<string | null>(readFavorite, writeFavorite, null);
}
