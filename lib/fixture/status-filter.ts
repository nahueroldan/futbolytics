import type { MatchStatus } from "@/lib/analytics/matches";

export const STATUS_FILTERS = ["all", "upcoming", "finished"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

/**
 * "upcoming" agrupa lo que todavia no termino (programado, en juego,
 * postergado). Los suspendidos solo aparecen en "all".
 */
export function matchesStatusFilter(
	status: MatchStatus,
	filter: StatusFilter,
): boolean {
	if (filter === "all") return true;
	if (filter === "finished") return status === "finished";
	return status === "scheduled" || status === "live" || status === "postponed";
}

export function filterByStatus<T extends { status: MatchStatus }>(
	items: T[],
	filter: StatusFilter,
): T[] {
	return filter === "all"
		? items
		: items.filter((m) => matchesStatusFilter(m.status, filter));
}

export function countByStatus(
	items: { status: MatchStatus }[],
): Record<StatusFilter, number> {
	return {
		all: items.length,
		upcoming: items.filter((m) => matchesStatusFilter(m.status, "upcoming"))
			.length,
		finished: items.filter((m) => matchesStatusFilter(m.status, "finished"))
			.length,
	};
}
