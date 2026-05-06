import { Award, Globe, Home, Trophy } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

interface SidebarProps {
	activeLeague?: string;
	className?: string;
}

export async function Sidebar({ activeLeague, className }: SidebarProps) {
	const t = await getTranslations("Sidebar");

	const items = [
		{ icon: Home, label: t("home"), href: "/", id: "home" },
		{
			icon: Trophy,
			label: t("ligaProfesional"),
			href: "/liga-profesional",
			id: "liga-profesional",
		},
		{
			icon: Award,
			label: t("copaArgentina"),
			href: "/copa-argentina",
			id: "copa-argentina",
		},
		{
			icon: Globe,
			label: t("libertadores"),
			href: "/libertadores",
			id: "libertadores",
		},
	];

	return (
		<aside
			className={cn(
				"w-16 lg:w-56 bg-sidebar border-r border-border flex flex-col items-center lg:items-start py-4 px-2 lg:px-4 gap-1",
				className,
			)}
		>
			<div className="size-10 rounded-xl bg-linear-to-br from-primary to-chart-3 flex items-center justify-center text-lg font-bold text-primary-foreground mb-6 shadow-lg shadow-primary/20">
				F
			</div>
			{items.map((item) => {
				const Icon = item.icon;
				const isActive = activeLeague === item.id;
				return (
					<Link
						key={item.id}
						href={item.href}
						className={cn(
							"w-full flex items-center gap-3 px-2 lg:px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200",
							"hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
							"text-sidebar-foreground",
							isActive &&
								"bg-sidebar-accent text-sidebar-accent-foreground shadow-sm",
						)}
					>
						<Icon className="size-[18px] shrink-0" />
						<span className="hidden lg:inline">{item.label}</span>
					</Link>
				);
			})}
		</aside>
	);
}
