import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { cardPaint } from "@/lib/ui/card-paint";
import { cn } from "@/lib/utils";
import { CrestLink } from "./crest-link";

/**
 * Tarjeta de lider de zona. Sin placa: el degradado en diagonal con los
 * colores del escudo se oscurece (o aclara) del lado del texto hasta AA
 * (`cardPaint`, el mismo metodo de la tarjeta del campeon) y deja el color vivo
 * del club del lado del escudo. El nombre del equipo no se muestra: va en el
 * tooltip del escudo (hover y foco) y como texto para lectores.
 */
export function LeaderCard({
	label,
	team,
	points,
	played,
	className,
}: {
	label: string;
	team: TeamRef;
	points: number;
	played: number;
	className?: string;
}) {
	const t = useTranslations("Home");
	const crest = getCrestSrc(team.slug);
	const paint = cardPaint(crest ? getTeamColors(team.slug).colors : null);
	return (
		<div
			className={cn("lcard lift", className)}
			data-edge={paint.edge}
			style={
				{
					background: paint.background,
					"--lc-fg": paint.color,
				} as React.CSSProperties
			}
		>
			<div className="lcard-body">
				<p className="eyebrow lcard-label">{label}</p>
				<span className="sr-only">{team.name}</span>
				<p className="lcard-pts num">{points}</p>
				<p className="lcard-sub">{t("ptsIn", { n: played })}</p>
			</div>
			<CrestLink href={`/equipos/${team.slug}`} name={team.name}>
				<span aria-hidden="true" className="lcard-crest">
					{crest ? (
						// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
						<img
							src={getCrestHdSrc(team.slug) ?? crest}
							alt=""
							width={128}
							height={128}
							decoding="async"
							className="size-full object-contain"
						/>
					) : null}
				</span>
				<span aria-hidden="true" className="lcard-badge">
					<Star className="size-4 fill-current" />
				</span>
			</CrestLink>
		</div>
	);
}
