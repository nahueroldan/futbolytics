"use client";

import { Palette } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useTheme } from "./theme-provider";

const colors = [
	{ key: "green" as const, label: "Verde", className: "bg-green-500" },
	{ key: "blue" as const, label: "Azul", className: "bg-blue-500" },
	{ key: "red" as const, label: "Rojo", className: "bg-red-500" },
	{ key: "purple" as const, label: "Púrpura", className: "bg-purple-500" },
	{ key: "orange" as const, label: "Naranja", className: "bg-orange-500" },
	{ key: "dark-gold" as const, label: "Dark/Gold", className: "bg-amber-500" },
];

interface ColorPickerProps {
	expanded?: boolean;
}

export function ColorPicker({ expanded = false }: ColorPickerProps) {
	const { color, setColor } = useTheme();
	const [open, setOpen] = useState(false);

	return (
		<div className="relative">
			{expanded ? (
				<div className="space-y-3">
					<div className="flex items-center gap-2 text-sm font-medium text-sidebar-foreground">
						<Palette className="size-4" />
						<span>Tema de colores</span>
					</div>
					<div className="flex flex-wrap gap-2">
						{colors.map((c) => (
							<button
								key={c.key}
								type="button"
								onClick={() => setColor(c.key)}
								className={cn(
									"size-8 rounded-full border-2 transition-all duration-200 hover:scale-110",
									c.className,
									color === c.key
										? "border-white shadow-md scale-110"
										: "border-transparent opacity-70 hover:opacity-100",
								)}
								title={c.label}
								aria-label={c.label}
							/>
						))}
					</div>
				</div>
			) : (
				<>
					<button
						type="button"
						onClick={() => setOpen((v) => !v)}
						className="flex items-center justify-center size-9 rounded-lg text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
						title="Cambiar tema"
						aria-label="Cambiar tema"
					>
						<Palette className="size-[18px]" />
					</button>
					{open && (
						<div className="absolute left-full bottom-0 ml-2 p-3 rounded-xl bg-card border border-border shadow-lg flex gap-2 z-50">
							{colors.map((c) => (
								<button
									key={c.key}
									type="button"
									onClick={() => {
										setColor(c.key);
										setOpen(false);
									}}
									className={cn(
										"size-7 rounded-full border-2 transition-all duration-200 hover:scale-110",
										c.className,
										color === c.key
											? "border-foreground shadow-md scale-110"
											: "border-transparent opacity-70 hover:opacity-100",
									)}
									title={c.label}
									aria-label={c.label}
								/>
							))}
						</div>
					)}
				</>
			)}
		</div>
	);
}
