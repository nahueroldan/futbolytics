export function Header() {
	return (
		<header className="flex items-center justify-between px-4 lg:px-8 py-4 border-b border-[var(--border)]">
			<div>
				<h1 className="text-xl lg:text-2xl font-bold text-[var(--foreground)]">
					Futbolytics
				</h1>
				<p className="text-sm text-[var(--muted-foreground)]">
					Liga Profesional Argentina
				</p>
			</div>
		</header>
	);
}
