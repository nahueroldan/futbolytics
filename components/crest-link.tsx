"use client";

import type { ReactNode } from "react";
import { Link } from "@/lib/i18n";
import { Tooltip } from "./tooltip";

/**
 * Enlace al equipo con su nombre como tooltip (hover y foco) y aria-label. Es
 * cliente porque `Tooltip` clona su hijo: el enlace tiene que crearse aca.
 */
export function CrestLink({
	href,
	name,
	children,
}: {
	href: string;
	name: string;
	children: ReactNode;
}) {
	return (
		<Tooltip label={name} side="top">
			<Link href={href} aria-label={name} className="lcard-crest-link">
				{children}
			</Link>
		</Tooltip>
	);
}
