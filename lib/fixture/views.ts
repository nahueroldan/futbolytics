import type { PillItem } from "@/components/pill-nav";

/** Pestanas "Por fecha" / "Por dia" del fixture. */
export function fixtureViewItems(
	current: "round" | "day",
	roundLabel: string,
	dayLabel: string,
): PillItem[] {
	return [
		{ href: "/fixture", label: roundLabel, current: current === "round" },
		{ href: "/fixture/dia", label: dayLabel, current: current === "day" },
	];
}
