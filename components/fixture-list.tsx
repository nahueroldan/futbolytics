"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import type { Match, MatchEventsByFixture } from "@/lib/data/types";
import {
	countByStatus,
	filterByStatus,
	type StatusFilter,
} from "@/lib/fixture/status-filter";
import { useFavorite } from "@/lib/use-favorite";
import { MatchRow } from "./match-row";
import { ResultCard } from "./result-card";
import { StatusFilterBar } from "./status-filter";

export interface FixtureGroup {
	key: string;
	title: string;
	/** Texto de apoyo opcional, por ejemplo la fecha del torneo. */
	subtitle?: string;
	matches: { match: Match; stage?: string }[];
}

/**
 * Lista de partidos agrupados: filtro de estado en el cliente, grupos
 * colapsables con contador y resaltado de los partidos del equipo favorito.
 * El HTML inicial (servidor) muestra "Todos" y todo expandido.
 */
export function FixtureList({
	groups,
	featured,
	featuredCount = 0,
	events,
}: {
	groups: FixtureGroup[];
	/** Tarjetas de los partidos programados (se arman en el servidor). */
	featured?: ReactNode;
	/** Cuantos partidos programados hay en `featured`: suman a Todos y Proximos. */
	featuredCount?: number;
	/** Goles y tarjetas de los partidos finalizados (una sola consulta en el servidor). */
	events?: MatchEventsByFixture;
}) {
	const t = useTranslations("Fixture");
	const tCard = useTranslations("MatchCard");
	const [filter, setFilter] = useState<StatusFilter>("all");
	const [favorite] = useFavorite();

	const all = groups.flatMap((g) => g.matches.map((m) => m.match));
	const base = countByStatus(all);
	const counts = {
		...base,
		all: base.all + featuredCount,
		upcoming: base.upcoming + featuredCount,
	};
	const showFeatured = featuredCount > 0 && filter !== "finished";
	const visible = groups
		.map((g) => ({
			...g,
			matches: g.matches.filter(
				(m) => filterByStatus([m.match], filter).length > 0,
			),
		}))
		.filter((g) => g.matches.length > 0);

	return (
		<div className="space-y-6">
			<StatusFilterBar value={filter} onChange={setFilter} counts={counts} />
			{showFeatured ? (
				<section aria-labelledby="proximos-tarjetas" className="space-y-3">
					<h3 id="proximos-tarjetas" className="eyebrow text-muted">
						{tCard("featured")}
					</h3>
					{featured}
				</section>
			) : null}
			{visible.length === 0 && !showFeatured ? (
				<p role="status" className="text-muted">
					{t("filterEmpty")}
				</p>
			) : (
				visible.map((g) => (
					<details key={g.key} open className="group-block">
						<summary className="group-summary">
							<ChevronDown
								aria-hidden="true"
								className="chevron size-5 shrink-0"
							/>
							<span className="min-w-0 flex-1 first-letter:uppercase">
								<span className="font-bold">{g.title}</span>
								{g.subtitle ? (
									<span className="ml-2 text-muted">{g.subtitle}</span>
								) : null}
							</span>
							<span className="num rounded-full border border-line-strong bg-raised px-2.5 py-0.5 text-xs font-semibold">
								{t("groupCount", { n: g.matches.length })}
							</span>
						</summary>
						<ul className="match-list">
							{g.matches.map(({ match, stage }) =>
								match.status === "finished" ? (
									<ResultCard
										key={match.id}
										match={match}
										events={events?.[match.id]}
										showStage={stage}
									/>
								) : (
									<MatchRow
										key={match.id}
										match={match}
										showStage={stage}
										highlight={
											favorite !== null &&
											(match.home.slug === favorite ||
												match.away.slug === favorite)
										}
									/>
								),
							)}
						</ul>
					</details>
				))
			)}
		</div>
	);
}
