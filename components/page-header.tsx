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
		<header className="page-hero mb-8">
			<h1 className="display t-page">{title}</h1>
			{lead ? (
				<p className="mt-3 max-w-[60ch] text-base text-muted sm:text-lg">
					{lead}
				</p>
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
