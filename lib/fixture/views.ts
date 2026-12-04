import type { PillItem } from "@/components/pill-nav";
import { compHref } from "@/lib/competitions";

/** Pestanas "Por fecha" / "Por dia" del fixture. */
export function fixtureViewItems(
	compKey: string,
	current: "round" | "day",
	roundLabel: string,
	dayLabel: string,
): PillItem[] {
	return [
		{
			href: compHref(compKey, "fixture"),
			label: roundLabel,
			current: current === "round",
		},
		{
			href: compHref(compKey, "fixture", "dia"),
			label: dayLabel,
			current: current === "day",
		},
	];
}
