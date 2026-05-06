import { getTranslations } from "next-intl/server";

export async function Header() {
	const t = await getTranslations("Dashboard");

	return (
		<header className="sticky top-0 z-30 flex items-center justify-between px-4 lg:px-8 py-5 border-b border-border bg-background/80 backdrop-blur-md">
			<div className="flex items-center gap-4">
				<div>
					<h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">
						{t("greeting")}
					</h1>
					<p className="text-sm text-muted-foreground font-medium mt-0.5">
						{t("subtitle")}
					</p>
				</div>
			</div>
			<div className="flex items-center gap-2">
				<span className="relative flex size-3">
					<span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
					<span className="relative inline-flex rounded-full size-3 bg-primary" />
				</span>
				<span className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
					2025/2026 {t("seasonBadge")}
				</span>
			</div>
		</header>
	);
}
