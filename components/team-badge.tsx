import { initialsOf } from "@/lib/analytics/matches";
import { cn } from "@/lib/utils";

const SIZES = {
	sm: "size-6 text-[0.5rem]",
	md: "size-8 text-[0.625rem]",
	lg: "size-20 text-xl",
} as const;

/**
 * Escudo generico con las iniciales del equipo. No usamos escudos reales:
 * falta resolver su licencia y origen (ver metodologia / reporte).
 */
export function TeamBadge({
	name,
	shortCode,
	size = "md",
	className,
}: {
	name: string;
	shortCode?: string | null;
	size?: keyof typeof SIZES;
	className?: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"relative inline-flex shrink-0 items-center justify-center font-display font-bold text-chalk",
				SIZES[size],
				className,
			)}
		>
			<svg
				viewBox="0 0 32 38"
				className="absolute inset-0 size-full"
				role="presentation"
			>
				<path
					d="M16 1.5 29.5 5v13.2c0 8.2-5.6 14.2-13.5 18.3C8.1 32.400 2.500 26.400 2.500 18.200V5z"
					fill="var(--pitch)"
					stroke="var(--line)"
					strokeWidth="1"
				/>
				<path d="M16 1.500v35" stroke="var(--chalk)" strokeOpacity=".18" />
			</svg>
			<span className="relative -mt-0.5 num tracking-tight">
				{initialsOf(name, shortCode)}
			</span>
		</span>
	);
}
