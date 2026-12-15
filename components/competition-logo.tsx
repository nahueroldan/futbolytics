import Image from "next/image";
import type { Competition } from "@/lib/competitions";
import { cn } from "@/lib/utils";

/**
 * Logo de la competencia para una superficie:
 * - sin variante oscura (`logoDark`): el logo del catalogo, tal cual (la LPF es
 *   un emblema con su propio fondo y se lee sobre cualquier color);
 * - `surface="bar"` (encabezado, de color variable segun el tema del equipo):
 *   la variante para fondos oscuros sobre una placa oscura fija (`.logo-plate`,
 *   el lenguaje de placas de las cartas), asi contrasta siempre;
 * - `surface="page"` (titulo de pagina, sobre `paper`): las dos variantes,
 *   alternadas por CSS segun el tema claro/oscuro (`.logo-for-light` y
 *   `.logo-for-dark`, sin JS ni parpadeo).
 * Decorativo (`alt=""`): el nombre de la competencia va siempre como texto.
 */
export function CompetitionLogo({
	competition,
	surface,
	className,
	priority = false,
}: {
	competition: Competition;
	surface: "bar" | "page";
	className?: string;
	priority?: boolean;
}) {
	const dark = competition.logoDark;
	const light = (
		<Image
			src={competition.logo}
			alt=""
			width={competition.logoWidth}
			height={competition.logoHeight}
			priority={priority}
			unoptimized
			className={cn(className, surface === "page" && dark && "logo-for-light")}
		/>
	);
	if (!dark) return light;
	const onDark = (
		<Image
			src={dark.src}
			alt=""
			width={dark.width}
			height={dark.height}
			priority={priority}
			unoptimized
			className={cn(className, surface === "page" && "logo-for-dark")}
		/>
	);
	if (surface === "bar") return <span className="logo-plate">{onDark}</span>;
	return (
		<>
			{light}
			{onDark}
		</>
	);
}
