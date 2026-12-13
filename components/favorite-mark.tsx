"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode } from "react";
import { useFavorite } from "@/lib/use-favorite";

/** Estrella chica + texto para lectores si `slug` es el equipo favorito. */
export function FavoriteMark({ slug }: { slug: string }) {
	const t = useTranslations("Favorite");
	const [favorite] = useFavorite();
	if (favorite !== slug) return null;
	return (
		<>
			<Star
				aria-hidden="true"
				className="size-3.5 shrink-0 fill-fav text-fav"
			/>
			<span className="sr-only">({t("mark")})</span>
		</>
	);
}

/** Fila de tabla que se destaca si pertenece al equipo favorito. */
export function FavoriteRow({
	slug,
	className,
	style,
	children,
}: {
	slug: string | null;
	className?: string;
	style?: CSSProperties;
	children: ReactNode;
}) {
	const [favorite] = useFavorite();
	const isFav = slug !== null && favorite === slug;
	return (
		<tr
			className={[className, isFav ? "is-favorite" : null]
				.filter(Boolean)
				.join(" ")}
			data-favorite={isFav ? "true" : undefined}
			style={style}
		>
			{children}
		</tr>
	);
}

/**
 * Resalta una tarjeta de partido si juega el favorito: el anillo y, solo con
 * `label`, la pill con estrella y texto "Mi equipo". La pill va unicamente en
 * "Proximos partidos" (MatchCard); en resultados, fixture y llaves no se pasa.
 */
export function FavoriteMatchMark({
	home,
	away,
	label,
}: {
	home: string;
	away: string;
	label?: string;
}) {
	const [favorite] = useFavorite();
	if (favorite === null || (favorite !== home && favorite !== away))
		return null;
	return (
		<>
			<span aria-hidden="true" className="mcard-fav-ring" />
			{label ? (
				<span className="mcard-fav">
					<Star aria-hidden="true" className="size-3 fill-current" />
					{label}
				</span>
			) : null}
		</>
	);
}
