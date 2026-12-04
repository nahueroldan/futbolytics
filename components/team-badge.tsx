import { initialsOf } from "@/lib/analytics/matches";
import { getCrestHdSrc, getCrestSrc } from "@/lib/teams";
import { cn } from "@/lib/utils";

const SIZES = {
	sm: "size-8 text-[0.625rem]",
	md: "size-11 text-xs",
	lg: "size-26 text-3xl",
	/** 48 px en movil y 64 px desde 640 px (tarjeta de resultado y de cruce). */
	xl: "size-12 text-base sm:size-16 sm:text-xl",
} as const;

/** Sombra del escudo: suave en los chicos (filas de tabla) y mas marcada en los grandes (`globals.css`). */
const SHADOW = {
	sm: "crest-shadow-sm",
	md: "crest-shadow-sm",
	lg: "crest-shadow",
	xl: "crest-shadow",
} as const;

/** Lado en px de cada tamano (size-8/11/26/16): width/height fijos evitan layout shift. */
const PIXELS = { sm: 32, md: 44, lg: 104, xl: 64 } as const;

/** Desde este alto (px) se usa el escudo HD (/crests/hd) en vez del chico (<= 128 px). */
export const HD_MIN_PX = 80;

/**
 * Escudo del equipo. Si tenemos el archivo en public/crests/<slug>.webp lo
 * muestra (o el HD, public/crests/hd/<slug>.webp, cuando se renderiza a >= 80 px); si falta (o no se pasa slug) cae al escudo generico con iniciales.
 * El alt va vacio porque el nombre del equipo siempre se muestra al lado y el
 * badge es decorativo (aria-hidden).
 */
export function TeamBadge({
	slug,
	name,
	shortCode,
	size = "md",
	className,
}: {
	slug?: string | null;
	name: string;
	shortCode?: string | null;
	size?: keyof typeof SIZES;
	className?: string;
}) {
	const crest =
		PIXELS[size] >= HD_MIN_PX ? getCrestHdSrc(slug) : getCrestSrc(slug);
	if (crest) {
		return (
			<span
				aria-hidden="true"
				className={cn("inline-flex shrink-0", SIZES[size], className)}
			>
				{/* biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public */}
				<img
					src={crest}
					alt=""
					width={PIXELS[size]}
					height={PIXELS[size]}
					loading="lazy"
					decoding="async"
					className={cn("size-full object-contain", SHADOW[size])}
				/>
			</span>
		);
	}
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
