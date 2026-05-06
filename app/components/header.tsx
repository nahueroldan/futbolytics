import { Activity } from "lucide-react";
import { getTranslations } from "next-intl/server";

export async function Header() {
	const t = await getTranslations("Header");

	return (
		<header className="relative flex items-center justify-between px-4 lg:px-8 py-5 border-b border-border bg-linear-to-r from-card via-card to-muted/30 overflow-hidden">
			<div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent" />
			<div className="relative flex items-center gap-4">
				<div className="size-11 rounded-xl bg-linear-to-br from-primary to-chart-3 flex items-center justify-center shadow-lg shadow-primary/20">
					<Activity className="size-6 text-primary-foreground" />
				</div>
				<div>
					<h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">
						{t("title")}
					</h1>
					<p className="text-sm text-muted-foreground font-medium">
						{t("subtitle")}
					</p>
				</div>
			</div>
		</header>
	);
}
