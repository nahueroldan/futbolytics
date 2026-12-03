/** Fondo neutro para equipos sin colores calculados. */
export const NEUTRAL_COLOR = "#3a4640";

const HEX = /^#[0-9a-f]{6}$/i;

/** Hasta 3 colores `#rrggbb` validos, en el orden dado; sin ninguno, el neutro. */
export function normalizeColors(
	colors: readonly string[] | null | undefined,
): string[] {
	const valid = (colors ?? []).filter((c) => HEX.test(c)).slice(0, 3);
	return valid.length > 0 ? valid : [NEUTRAL_COLOR];
}

export interface StripParts {
	/** Dia legible con la primera letra en mayuscula ("Dom, 29 nov"). */
	day: string;
	/** Hora `HH:mm` (obligatoria: sin dato queda `--:--`). */
	time: string;
	/** Fase: Octavos, Cuartos o Fecha N. */
	tag: string;
}

const TIME = /^\d{1,2}:\d{2}$/;

/** Compone las partes de la placa inferior de la tarjeta versus (dia, hora, fase). */
export function stripParts(input: {
	day: string;
	time: string;
	tag: string;
}): StripParts {
	const day = input.day.trim();
	return {
		day: day.charAt(0).toLocaleUpperCase() + day.slice(1),
		time: TIME.test(input.time.trim()) ? input.time.trim() : "--:--",
		tag: input.tag.trim(),
	};
}

/**
 * Columnas de la grilla de tarjetas: el maximo pedido, salvo 2 o 4 tarjetas
 * (en 3 columnas dejarian una huerfana o una fila de una sola): usan 2.
 */
export function gridColumns(count: number, max: 2 | 3 = 3): 1 | 2 | 3 {
	if (count <= 1) return 1;
	if (max === 2 || count === 2 || count === 4) return 2;
	return 3;
}
