import Link from "next/link";
import { cn } from "@/lib/utils";

interface SidebarProps {
	activeLeague?: string;
	className?: string;
}

export function Sidebar({ activeLeague, className }: SidebarProps) {
	const items = [
		{ icon: "🏠", label: "Inicio", href: "/" },
		{
			icon: "🇦🇷",
			label: "Liga Profesional",
			href: "/liga-profesional",
			id: "liga-profesional",
		},
		{
			icon: "🏆",
			label: "Copa Argentina",
			href: "/copa-argentina",
			id: "copa-argentina",
		},
		{
			icon: "🌎",
			label: "Libertadores",
			href: "/libertadores",
			id: "libertadores",
		},
	];

	return (
		<aside
			className={cn(
				"w-16 lg:w-56 bg-[var(--sidebar)] border-r border-[var(--border)] flex flex-col items-center lg:items-start py-4 px-2 lg:px-4 gap-2",
				className,
			)}
		>
			<div className="w-10 h-10 rounded-xl bg-[var(--accent)] flex items-center justify-center text-lg font-bold text-[var(--accent-foreground)] mb-4">
				F
			</div>
			{items.map((item) => (
				<Link
					key={item.id || item.label}
					href={item.href}
					className={cn(
						"w-full flex items-center gap-3 px-2 lg:px-3 py-2 rounded-xl text-sm transition-all",
						"hover:bg-[var(--accent)]/20",
						"text-[var(--sidebar-foreground)]",
						activeLeague === item.id &&
							"bg-[var(--accent)] text-[var(--accent-foreground)] font-medium",
					)}
				>
					<span className="text-lg">{item.icon}</span>
					<span className="hidden lg:inline">{item.label}</span>
				</Link>
			))}
		</aside>
	);
}
