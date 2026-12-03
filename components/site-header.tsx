import { CompetitionBadge } from "./competition-badge";
import { NavLinks } from "./nav-links";

export function SiteHeader() {
	return (
		<header className="brand-bar relative z-30">
			<div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
				<CompetitionBadge />
				<NavLinks />
			</div>
		</header>
	);
}
