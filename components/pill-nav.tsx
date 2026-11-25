import { Link } from "@/lib/i18n";

export interface PillItem {
	href: string;
	label: string;
	current: boolean;
}

/** Selector con URL compartible: enlaces reales, `aria-current` en el activo. */
export function PillNav({
	label,
	items,
}: {
	label: string;
	items: PillItem[];
}) {
	return (
		<nav aria-label={label} className="-mx-4 overflow-x-auto px-4">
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
