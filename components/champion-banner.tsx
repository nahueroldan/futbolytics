import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TeamRef } from "@/lib/data/types";
import { BannerCard } from "./banner-card";

/**
 * Banner de un campeon del inicio: Apertura, Clausura o Liga. Los tres son el
 * mismo banner (`BannerCard`, variante leader, trofeo y halo): ninguno destaca
 * sobre los otros y ninguno lleva cifras. Solo insignia, etiqueta, escudo
 * (enlace a la ficha) y nombre del club; en movil gira y el dorso trae el
 * enlace "Ver equipo".
 */
export function ChampionBanner({
	label,
	short,
	titleId,
	team,
}: {
	/** Titulo completo: "Campeon Apertura 2026". */
	label: string;
	/** Etiqueta corta del frente movil. */
	short: string;
	titleId: string;
	team: TeamRef;
}) {
	const t = useTranslations("Home");
	return (
		<BannerCard
			variant="leader"
			title={label}
			titleId={titleId}
			icon={<Trophy />}
			team={team}
			champion
			className="bn-champ"
			flip={{
				short,
				open: t("bannerFlip", { team: team.name }),
				close: t("bannerBack"),
				seeTeam: t("bannerSeeTeam"),
			}}
		/>
	);
}
