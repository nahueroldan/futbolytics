"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TooltipSide } from "@/lib/ui/tooltip";
import { useFavorite } from "@/lib/use-favorite";
import { cn } from "@/lib/utils";
import { IconButton } from "./icon-button";

/**
 * Estrella para marcar "Mi equipo". Un solo favorito: marcar otro reemplaza al
 * anterior. Solo icono: el texto va en el tooltip y en el aria-label.
 */
export function FavoriteButton({
	slug,
	name,
	className,
	side,
}: {
	slug: string;
	name: string;
	className?: string;
	side?: TooltipSide;
}) {
	const t = useTranslations("Favorite");
	const [favorite, setFavorite] = useFavorite();
	const pressed = favorite === slug;
	return (
		<IconButton
			variant="fav"
			icon={Star}
			iconClassName={cn(pressed ? "fill-fav text-fav" : "text-muted")}
			label={t("toggle", { team: name })}
			pressed={pressed}
			onClick={() => setFavorite(pressed ? null : slug)}
			className={className}
			side={side}
		/>
	);
}
