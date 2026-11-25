import type { ReactNode } from "react";
import { FreshnessBadge } from "./freshness-badge";

export function PageHeader({
	title,
	lead,
	syncedAt,
	showFreshness = true,
	children,
}: {
	title: ReactNode;
	lead?: ReactNode;
	syncedAt: string | null;
	showFreshness?: boolean;
	children?: ReactNode;
}) {
	return (
		<header className="mb-8 border-b border-line pb-6">
			<h1 className="display text-5xl sm:text-7xl">{title}</h1>
			{lead ? (
				<p className="mt-3 max-w-[60ch] text-lg text-muted">{lead}</p>
			) : null}
			{children}
			{showFreshness ? (
				<div className="mt-4">
					<FreshnessBadge syncedAt={syncedAt} />
				</div>
			) : null}
		</header>
	);
}
