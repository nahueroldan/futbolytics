"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { readFavorite } from "@/lib/favorites";
import { browserStorage } from "@/lib/storage";
import type { FavoriteStats } from "@/lib/ui/home-banners";
import { useFavorite } from "@/lib/use-favorite";
import { BannerCard } from "./banner-card";

/**
 * Carta del favorito del inicio ("Mi equipo"): el mismo banner vertical protagonista que el
 * campeon (`BannerCard`, variante hero, con su giro movil y el mosaico en el
 * dorso), con el escudo del favorito, su posicion, PJ/G/E/P/GF/GC y el enlace a
 * su ficha. El favorito vive en localStorage y la pagina es estatica: el
 * servidor manda los datos de todos los equipos (`stats`) y aqui se elige el
 * del favorito despues de montar. Sin favorito (o sin fila en las tablas) no
 * renderiza nada y el `li` que la envuelve queda vacio (oculto por CSS).
 *
 * Mantiene `data-fav` y `data-fav-team` de <html>, que el script del <head> ya
 * dejo antes de pintar: el CSS acomoda el inicio (carta arriba en movil, dos
 * columnas en escritorio), reserva el lugar de la carta mientras hidrata y
 * oculta los banners de ese mismo equipo (campeon o lider) para no repetirlo.
 */
export function FavoriteBanner({
	stats,
	placeKind = "zone",
}: {
	stats: Record<string, FavoriteStats>;
	/** Como se llama el lugar en la tabla: "Zona A" (liga) o "Grupo A" (copa). */
	placeKind?: "zone" | "group";
}) {
	const t = useTranslations("Home");
	const [favorite] = useFavorite();
	const data = favorite ? stats[favorite] : undefined;

	// Lee el storage directo: en la hidratacion `favorite` aun es null y quitaria el atributo del script.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `favorite` dispara el efecto cuando cambia el favorito; el valor se lee del storage
	useEffect(() => {
		const stored = readFavorite(browserStorage());
		const root = document.documentElement;
		const has = Boolean(stored && stats[stored]);
		root.toggleAttribute("data-fav", has);
		// El favorito que no figura en las tablas no tiene carta: tampoco oculta banners de nadie.
		if (stored && has) root.setAttribute("data-fav-team", stored);
		else root.removeAttribute("data-fav-team");
	}, [favorite, stats]);

	if (!data) return null;
	const { team, zone } = data;
	const place = zone
		? t("favoriteZone", {
				zone: t(placeKind === "group" ? "groupShort" : "zoneShort", {
					zone: zone.name,
				}),
				n: zone.position,
			})
		: data.annualPosition !== null
			? t("favoriteAnnual", { n: data.annualPosition })
			: null;
	return (
		<BannerCard
			variant="hero"
			title={t("favoriteTitle")}
			titleId="favorite-title"
			icon={<Star className="fill-current" />}
			team={team}
			points={data.points}
			unit={t("championPoints", { n: data.points })}
			flip={{
				short: t("favoriteShort"),
				open: t("bannerFlip", { team: team.name }),
				close: t("bannerBack"),
				seeTeam: t("bannerSeeTeam"),
			}}
			detail={
				<>
					{place ? <span className="bn-line">{place}</span> : null}
					<span className="bn-line">
						{t("favoriteRecord", {
							p: data.played,
							w: data.won,
							d: data.drawn,
							l: data.lost,
						})}
					</span>
					<span className="bn-line">
						{t("favoriteGoals", {
							gf: data.goalsFor,
							ga: data.goalsAgainst,
						})}
					</span>
				</>
			}
		/>
	);
}
