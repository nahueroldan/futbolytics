import type { CSSProperties } from "react";
import type { TeamColors } from "@/lib/teams";
import { patternPaint } from "@/lib/ui/pattern-paint";
import { cn } from "@/lib/utils";

/**
 * Avatar de un jugador SIN foto: aro con las bandas del club (`patternPaint`) y
 * adentro una placa oscura con la etiqueta de posicion (ARQ, DFC, MC, DC...).
 * El texto va sobre la placa (blanco sobre #1a1a1a, AA), nunca sobre el color
 * del club. Es decorativo: el nombre y la posicion los dice el contexto.
 */
export function PlayerAvatar({
	colors,
	label,
	size = "md",
	className,
}: {
	colors: Pick<TeamColors, "colors" | "pattern">;
	label: string;
	size?: "sm" | "md";
	className?: string;
}) {
	const style = {
		background: patternPaint(colors.colors, colors.pattern),
	} as CSSProperties;
	return (
		<span
			aria-hidden="true"
			style={style}
			className={cn("pavatar", `pavatar-${size}`, className)}
		>
			<span className="pavatar-inner">{label}</span>
		</span>
	);
}
