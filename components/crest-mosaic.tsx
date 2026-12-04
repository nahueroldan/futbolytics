import { useId } from "react";

/**
 * Mosaico espaciado del escudo en gris (SVG `<pattern>`), el fondo del dorso de
 * las cartas de equipos y de los banners moviles del inicio. Va sobre los
 * colores planos del club (`.crest-mosaic` lo hace monocromo y tenue) y NUNCA
 * lleva texto encima: el texto va en la placa oscura. El tamano de la ficha
 * se mide en unidades del `viewBox`: por defecto una ficha de 28,5 con el
 * escudo de 17 (huecos de 11,5) en un lienzo 3:4, girado -20 grados.
 */
export function CrestMosaic({
	crest,
	width = 100,
	height = 133,
	tile = 28.5,
	size = 17,
	className,
}: {
	crest: string;
	/** Ancho del `viewBox` (el SVG lo rellena con `slice`). */
	width?: number;
	height?: number;
	/** Lado de cada ficha. */
	tile?: number;
	/** Lado del escudo dentro de la ficha. */
	size?: number;
	className?: string;
}) {
	const id = useId();
	const gap = (tile - size) / 2;
	return (
		<svg
			className={className ? `crest-mosaic ${className}` : "crest-mosaic"}
			viewBox={`0 0 ${width} ${height}`}
			preserveAspectRatio="xMidYMid slice"
			aria-hidden="true"
			focusable="false"
		>
			<defs>
				<pattern
					id={id}
					width={tile}
					height={tile}
					patternUnits="userSpaceOnUse"
					patternTransform={`rotate(-20 ${width / 2} ${height / 2})`}
				>
					<image href={crest} x={gap} y={gap} width={size} height={size} />
				</pattern>
			</defs>
			<rect
				x={-width}
				y={-height}
				width={width * 3}
				height={height * 3}
				fill={`url(#${id})`}
			/>
		</svg>
	);
}
