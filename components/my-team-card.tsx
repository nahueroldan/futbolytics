"use client";

import { Star, StarOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { TeamSummary } from "@/lib/analytics/summaries";
import { formatShortDay, formatTime } from "@/lib/format";
import { Link } from "@/lib/i18n";
import { useFavorite } from "@/lib/use-favorite";
import { FormStrip } from "./form-strip";
import { IconButton } from "./icon-button";
import { TeamBadge } from "./team-badge";

/**
 * Tarjeta "Mi equipo" de la home. Solo aparece despues de montar y si hay un
 * favorito guardado que existe en `summaries` (mapa slug -> resumen).
 */
export function MyTeamCard({
	summaries,
}: {
	summaries: Record<string, TeamSummary>;
}) {
	const t = useTranslations("MyTeam");
	const tT = useTranslations("Team");
	const locale = useLocale();
	const [favorite, setFavorite] = useFavorite();
	const team = favorite ? summaries[favorite] : undefined;
	if (!team) return null;

	return (
		<section
			aria-labelledby="mi-equipo"
			className="card border-l-4 border-l-fav bg-fav-bg/60 p-5 sm:p-6"
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 id="mi-equipo" className="eyebrow flex items-center gap-2 text-fav">
					<Star aria-hidden="true" className="size-4 fill-fav" />
					{t("title")}
				</h2>
				<IconButton
					icon={StarOff}
					label={t("remove")}
					onClick={() => setFavorite(null)}
				/>
			</div>
			<div className="mt-3 flex items-center gap-4">
				<TeamBadge
					slug={team.slug}
					name={team.name}
					shortCode={team.shortCode}
					size="lg"
				/>
				<Link
					href={`/equipos/${team.slug}`}
					className="display t-h1 no-underline hover:underline"
				>
					{team.name}
				</Link>
			</div>
			<dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
				<div>
					<dt className="text-sm text-muted">
						{team.zone
							? tT("zoneLabel", { zone: team.zone.group })
							: t("noZone")}
					</dt>
					<dd className="display num t-stat">
						{team.zone ? tT("position", { n: team.zone.position }) : "–"}
						{team.zone ? (
							<span className="ml-2 text-lg text-muted">
								{tT("pts", { n: team.zone.points })}
							</span>
						) : null}
					</dd>
				</div>
				<div>
					<dt className="text-sm text-muted">{tT("annualLabel")}</dt>
					<dd className="display num t-stat">
						{team.annual ? tT("position", { n: team.annual.position }) : "–"}
						{team.annual ? (
							<span className="ml-2 text-lg text-muted">
								{tT("pts", { n: team.annual.points })}
							</span>
						) : null}
					</dd>
				</div>
				<div>
					<dt className="text-sm text-muted">{tT("form5")}</dt>
					<dd className="mt-1.5">
						<FormStrip results={team.form} size="md" />
					</dd>
				</div>
				<div>
					<dt className="text-sm text-muted">{t("next")}</dt>
					<dd className="text-sm">
						{team.next ? (
							<>
								<span className="block font-bold">
									{team.next.home
										? t("nextHome", { rival: team.next.rival })
										: t("nextAway", { rival: team.next.rival })}
								</span>
								<time dateTime={team.next.date} className="num text-muted">
									{formatShortDay(team.next.date, locale)},{" "}
									{formatTime(team.next.date, locale)}
								</time>
							</>
						) : (
							<span className="text-muted">{t("noNext")}</span>
						)}
					</dd>
				</div>
			</dl>
		</section>
	);
}
