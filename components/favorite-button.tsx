"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFavorite } from "@/lib/use-favorite";
import { cn } from "@/lib/utils";

/**
 * Estrella para marcar "Mi equipo". Un solo favorito: marcar otro reemplaza al
 * anterior. Con `showLabel` agrega el texto visible.
 */
export function FavoriteButton({
	slug,
	name,
	showLabel,
	className,
}: {
	slug: string;
	name: string;
	showLabel?: boolean;
	className?: string;
}) {
	const t = useTranslations("Favorite");
	const [favorite, setFavorite] = useFavorite();
	const pressed = favorite === slug;
	return (
		<button
			type="button"
			aria-pressed={pressed}
			aria-label={t("toggle", { team: name })}
			title={t("toggle", { team: name })}
			onClick={() => setFavorite(pressed ? null : slug)}
			className={cn(
				"fav-btn inline-flex min-h-11 min-w-11 items-center justify-center gap-2 border border-line bg-surface px-2 text-sm font-semibold",
				showLabel && "px-3",
				className,
			)}
		>
			<Star
				aria-hidden="true"
				className={cn("size-5", pressed ? "fill-fav text-fav" : "text-muted")}
			/>
			{showLabel ? <span>{pressed ? t("isMine") : t("mark")}</span> : null}
		</button>
	);
}
