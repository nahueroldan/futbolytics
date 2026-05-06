import { getTranslations } from "next-intl/server";

export async function Header() {
	const t = await getTranslations("Header");

	return (
		<header className="sticky top-0 z-30 flex items-center justify-between px-4 lg:px-8 py-4 border-b border-white/5 bg-sidebar backdrop-blur-md shadow-md shadow-black/20">
			<div className="flex items-center gap-4">
				<div>
					<h1 className="text-xl lg:text-2xl font-bold tracking-tight text-white">
						{t("subtitle")}
					</h1>
				</div>
			</div>
			<div className="flex items-center gap-2">
				<span className="relative flex size-2.5">
					<span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
					<span className="relative inline-flex rounded-full size-2.5 bg-primary" />
				</span>
				<span className="text-xs font-semibold text-primary bg-primary/15 px-2.5 py-1 rounded-full">
					2025/2026
				</span>
			</div>
		</header>
	);
}
