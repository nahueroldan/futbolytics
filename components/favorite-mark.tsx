"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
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
	children,
}: {
	slug: string | null;
	className?: string;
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
		>
			{children}
		</tr>
	);
}
