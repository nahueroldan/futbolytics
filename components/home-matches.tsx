import { useTranslations } from "next-intl";
import { compHref } from "@/lib/competitions";
import type { Match, MatchEventsByFixture } from "@/lib/data/types";
import { Link } from "@/lib/i18n";
import { MatchCardGrid } from "./match-card";
import { MatchRow } from "./match-row";
import { ResultCard } from "./result-card";
import { ResultsGrid } from "./results-grid";

/**
 * "Proximos partidos" del inicio de una competencia (liga o copa): tarjetas para
 * los programados y filas para los demas (en juego, postergados). Un solo
 * bloque para todos los formatos.
 */
export function HomeUpcoming({
	matches,
	compKey,
}: {
	matches: Match[];
	compKey: string;
}) {
	const t = useTranslations("Home");
	const cards = matches.filter((m) => m.status === "scheduled");
	const rows = matches.filter((m) => m.status !== "scheduled");
	return (
		<section aria-labelledby="proximos" className="min-w-0 space-y-4">
			<div className="flex items-end justify-between gap-4">
				<h2 id="proximos" className="display t-h2">
					{t("upcoming")}
				</h2>
				<Link
					href={compHref(compKey, "fixture")}
					className="inline-flex min-h-11 items-center text-sm font-semibold underline"
				>
					{t("fullFixture")}
				</Link>
			</div>
			{cards.length ? (
				<MatchCardGrid matches={cards} userColumns favoriteMark />
			) : null}
			{rows.length ? (
				<ul className="match-list">
					{rows.map((m) => (
						<MatchRow key={m.id} match={m} stacked />
					))}
				</ul>
			) : null}
			{matches.length === 0 ? (
				<p className="text-muted">{t("noUpcoming")}</p>
			) : null}
		</section>
	);
}

/** "Ultimos resultados" del inicio de una competencia (liga o copa). */
export function HomeRecent({
	matches,
	events,
}: {
	matches: Match[];
	events: MatchEventsByFixture;
}) {
	const t = useTranslations("Home");
	return (
		<section aria-labelledby="ultimos" className="min-w-0 space-y-3">
			<h2 id="ultimos" className="display t-h2">
				{t("recent")}
			</h2>
			{matches.length ? (
				<ResultsGrid>
					{matches.map((m) => (
						<ResultCard key={m.id} match={m} events={events[m.id]} />
					))}
				</ResultsGrid>
			) : (
				<p className="text-muted">{t("noRecent")}</p>
			)}
		</section>
	);
}
