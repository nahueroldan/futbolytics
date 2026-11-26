"use client";

import { useEffect, useRef } from "react";
import { Link } from "@/lib/i18n";

export interface PillItem {
	href: string;
	label: string;
	current: boolean;
}

/**
 * Selector con URL compartible: enlaces reales, `aria-current` en el activo.
 * En pantallas angostas la lista scrollea: el activo se centra al montar para
 * que no quede fuera de vista.
 */
export function PillNav({
	label,
	items,
}: {
	label: string;
	items: PillItem[];
}) {
	const ref = useRef<HTMLElement>(null);
	useEffect(() => {
		const nav = ref.current;
		const active = nav?.querySelector<HTMLElement>("[aria-current]");
		if (!nav || !active) return;
		// Solo el scroll horizontal del propio nav; no mueve la pagina.
		const n = nav.getBoundingClientRect();
		const a = active.getBoundingClientRect();
		nav.scrollLeft += a.left - n.left - (n.width - a.width) / 2;
	}, []);

	return (
		<nav ref={ref} aria-label={label} className="-mx-4 overflow-x-auto px-4">
			<ul className="flex gap-2 pb-2">
				{items.map((i) => (
					<li key={i.href}>
						<Link
							href={i.href}
							aria-current={i.current ? "page" : undefined}
							className="pill-link no-underline"
						>
							{i.label}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}
