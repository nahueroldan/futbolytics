"use client";

import { useEffect } from "react";
import { readFavorite } from "@/lib/favorites";
import { browserStorage } from "@/lib/storage";
import {
	activeTeamTheme,
	applyTeamTheme,
	readTeamColorsEnabled,
	writeTeamColorsEnabled,
} from "@/lib/ui/team-theme";
import { useFavorite } from "@/lib/use-favorite";
import { useStored } from "@/lib/use-stored";

/** Preferencia "Usar colores de mi equipo" (encendida por defecto). */
export function useTeamColors() {
	return useStored<boolean>(
		readTeamColorsEnabled,
		writeTeamColorsEnabled,
		true,
	);
}

/**
 * Mantiene `data-team-theme` de <html> al dia cuando cambia el favorito o el
 * toggle de Ajustes (la estrella, "Quitar", otra pestana). El primer paint lo
 * resuelve TEAM_THEME_INIT_SCRIPT del <head>; esto cubre los cambios en vivo y
 * el 404 (shell sin ese script). No renderiza nada.
 *
 * Lee localStorage directo en el efecto: durante la hidratacion los hooks
 * devuelven el valor del servidor (sin favorito) y quitarian el atributo que
 * el script ya dejo; los hooks solo disparan el efecto cuando algo cambia.
 */
export function TeamThemeSync() {
	const [favorite] = useFavorite();
	const [enabled] = useTeamColors();
	// biome-ignore lint/correctness/useExhaustiveDependencies: favorite y enabled son los disparadores; el valor se lee del storage
	useEffect(() => {
		const storage = browserStorage();
		applyTeamTheme(
			activeTeamTheme(readFavorite(storage), readTeamColorsEnabled(storage)),
		);
	}, [favorite, enabled]);
	return null;
}
