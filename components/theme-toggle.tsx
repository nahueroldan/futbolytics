"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import {
	nextTheme,
	readTheme,
	type ThemeChoice,
	writeTheme,
} from "@/lib/theme";
import { useStored } from "@/lib/use-stored";

const ICON = { system: Monitor, light: Sun, dark: Moon } as const;

function applyTheme(theme: ThemeChoice) {
	const root = document.documentElement;
	if (theme === "system") root.removeAttribute("data-theme");
	else root.setAttribute("data-theme", theme);
}

/** Alterna Sistema, Claro y Oscuro. La eleccion se guarda en localStorage. */
export function ThemeToggle() {
	const t = useTranslations("Theme");
	const [theme, setTheme] = useStored<ThemeChoice>(
		readTheme,
		writeTheme,
		"system",
	);
	const Icon = ICON[theme];
	const next = nextTheme(theme);
	return (
		<button
			type="button"
			className="inline-flex size-11 items-center justify-center border border-line bg-surface"
			aria-label={t("change", { current: t(theme), next: t(next) })}
			title={t("change", { current: t(theme), next: t(next) })}
			onClick={() => {
				applyTheme(next);
				setTheme(next);
			}}
		>
			<Icon aria-hidden="true" className="size-5" />
		</button>
	);
}
