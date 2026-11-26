"use client";

import { ArrowDownAZ, Columns2, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { TeamRef } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import { halfPaint } from "@/lib/ui/match-card";
import { FavoriteButton } from "./favorite-button";
import { IconButton } from "./icon-button";

export interface TeamTile {
	team: TeamRef;
	zone: { group: string | null; position: number } | null;
	annual: { position: number; points: number } | null;
}

type Sort = "az" | "annual" | "zone";
const SORTS = [
	{ key: "az", icon: ArrowDownAZ, label: "sortAz" },
	{ key: "annual", icon: Trophy, label: "sortAnnual" },
	{ key: "zone", icon: Columns2, label: "sortZone" },
] as const;

const big = Number.POSITIVE_INFINITY;

function sortTiles(tiles: TeamTile[], sort: Sort, locale: string): TeamTile[] {
	const byName = (a: TeamTile, b: TeamTile) =>
		a.team.name.localeCompare(b.team.name, locale);
	return [...tiles].sort((a, b) => {
		if (sort === "annual") {
			return (
				(a.annual?.position ?? big) - (b.annual?.position ?? big) ||
				byName(a, b)
			);
		}
		if (sort === "zone") {
			return (
				(a.zone?.group ?? "~").localeCompare(b.zone?.group ?? "~") ||
				(a.zone?.position ?? big) - (b.zone?.position ?? big) ||
				byName(a, b)
			);
		}
		return byName(a, b);
	});
}

function Tile({ tile }: { tile: TeamTile }) {
	const t = useTranslations("Teams");
	const { team, zone, annual } = tile;
	const crest = getCrestSrc(team.slug);
	const paint = halfPaint(crest ? getTeamColors(team.slug).colors : null);
	return (
		<li className="lift h-full rounded-2xl">
			<div className="mcard flex h-full flex-col">
				<Link
					href={`/equipos/${team.slug}`}
					aria-label={team.name}
					className="tcard-zone mcard-team"
					data-edge={paint.edge}
					style={{ background: paint.background }}
				>
					{crest ? (
						// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
						<img
							src={getCrestHdSrc(team.slug) ?? crest}
							alt=""
							width={112}
							height={112}
							loading="lazy"
							decoding="async"
							className="mcard-crest"
						/>
					) : (
						<span aria-hidden="true" className="mcard-crest" />
					)}
				</Link>
				<div className="mcard-strip tcard-strip">
					<span className="min-w-0 flex-1">
						<Link
							href={`/equipos/${team.slug}`}
							className="block truncate font-bold no-underline"
						>
							{team.name}
						</Link>
						<span className="block text-xs text-muted">
							{zone
								? t("zonePos", { zone: zone.group ?? "", n: zone.position })
								: null}
							{zone && annual ? " / " : null}
							{annual ? t("annualPos", { n: annual.position }) : null}
						</span>
					</span>
					<span className="flex items-center gap-1">
						{annual ? (
							<span
								className="display num text-xl font-semibold italic"
								title={t("annualPts")}
							>
								{annual.points}
							</span>
						) : null}
						<FavoriteButton slug={team.slug} name={team.name} />
					</span>
				</div>
			</div>
		</li>
	);
}

/**
 * Grilla de equipos con la tarjeta de color del versus (escudo HD sobre los
 * colores del club). Orden por defecto: alfabetico; tambien por tabla anual o
 * por zona. Los filtros son botones de icono con tooltip.
 */
export function TeamsGrid({
	tiles,
	locale,
}: {
	tiles: TeamTile[];
	locale: string;
}) {
	const t = useTranslations("Teams");
	const [sort, setSort] = useState<Sort>("az");
	const sorted = useMemo(
		() => sortTiles(tiles, sort, locale),
		[tiles, sort, locale],
	);
	return (
		<div className="space-y-4">
			<fieldset className="flex gap-2" aria-label={t("sortLabel")}>
				{SORTS.map((s) => (
					<IconButton
						key={s.key}
						icon={s.icon}
						label={t(s.label)}
						side="bottom"
						pressed={sort === s.key}
						onClick={() => setSort(s.key)}
					/>
				))}
			</fieldset>
			<ul className="stagger grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{sorted.map((tile) => (
					<Tile key={tile.team.id} tile={tile} />
				))}
			</ul>
		</div>
	);
}
