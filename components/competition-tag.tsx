import Image from "next/image";
import type { Competition } from "@/lib/competitions";

/**
 * Etiqueta de competencia: emblema del catalogo sobre placa blanca (los logos
 * son oscuros) y nombre. Se usa solo cuando hay mas de una competencia.
 */
export function CompetitionTag({
	competition,
	label,
}: {
	competition: Competition | null;
	label: string;
}) {
	return (
		<span className="inline-flex items-center gap-2">
			{competition ? (
				<span className="inline-flex rounded-sm bg-white p-0.5">
					<Image
						src={competition.logo}
						alt=""
						width={competition.logoWidth}
						height={competition.logoHeight}
						unoptimized
						className="h-5 w-auto"
					/>
				</span>
			) : null}
			<span>{label}</span>
		</span>
	);
}
