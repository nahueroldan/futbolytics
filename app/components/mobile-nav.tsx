"use client";

import { Home, Menu, Users, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface MobileNavProps {
	leagues: {
		id: string;
		slug: string;
		name: string;
		logo_url: string | null;
	}[];
}

export function MobileNav({ leagues }: MobileNavProps) {
	const t = useTranslations("Sidebar");
	const pathname = usePathname();
	const [menuOpen, setMenuOpen] = useState(false);

	return (
		<>
			{/* Fixed top bar */}
			<nav className="lg:hidden fixed top-0 left-0 right-0 z-30 h-14 bg-sidebar border-b border-border flex items-center justify-between px-4">
				{/* Logo + brand */}
				<Link href="/" className="flex items-center gap-2">
					<Image
						src="/logos/logo-ball.png"
						alt="Futbolytics"
						width={32}
						height={32}
						className="object-contain"
					/>
					<span className="font-bold italic text-sidebar-foreground text-sm">
						Futbolytics
					</span>
				</Link>

				{/* Nav links + hamburger */}
				<div className="flex items-center gap-1">
					<Link
						href="/"
						className={cn(
							"p-2 rounded-lg transition-colors",
							pathname === "/"
								? "bg-sidebar-primary/20 text-sidebar-primary"
								: "text-sidebar-foreground/70 hover:text-sidebar-foreground",
						)}
					>
						<Home className="size-5" />
					</Link>
					<Link
						href="/equipos"
						className={cn(
							"p-2 rounded-lg transition-colors",
							pathname === "/equipos"
								? "bg-sidebar-primary/20 text-sidebar-primary"
								: "text-sidebar-foreground/70 hover:text-sidebar-foreground",
						)}
					>
						<Users className="size-5" />
					</Link>
					<button
						type="button"
						onClick={() => setMenuOpen((v) => !v)}
						className="p-2 rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground transition-colors"
						aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
					>
						{menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
					</button>
				</div>
			</nav>

			{/* Slide-down menu */}
			{menuOpen && (
				<div className="lg:hidden fixed top-14 left-0 right-0 z-20 bg-sidebar border-b border-border shadow-lg animate-in slide-in-from-top-2 duration-200">
					<div className="p-3 space-y-1">
						<p className="px-3 py-1 text-xs font-semibold text-sidebar-foreground/50 uppercase tracking-wider">
							{t("competitions")}
						</p>
						{leagues.map((league) => (
							<Link
								key={league.id}
								href={`/${league.slug}`}
								onClick={() => setMenuOpen(false)}
								className={cn(
									"flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-colors",
									"text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
									pathname === `/${league.slug}` &&
										"bg-sidebar-primary/20 text-sidebar-primary font-bold",
								)}
							>
								{league.name}
							</Link>
						))}
					</div>
				</div>
			)}
		</>
	);
}
