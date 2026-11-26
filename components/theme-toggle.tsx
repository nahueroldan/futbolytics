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
import { IconButton } from "./icon-button";

const ICON = { system: Monitor, light: Sun, dark: Moon } as const;

function applyTheme(theme: ThemeChoice) {
	const root = document.documentElement;
	if (theme === "system") root.removeAttribute("data-theme");
	else root.setAttribute("data-theme", theme);
}

/** Cambia el tema con un crossfade del navegador (View Transitions) si hay y no hay reduced-motion. */
function applyThemeAnimated(theme: ThemeChoice) {
	const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	const doc = document as Document & {
		startViewTransition?: (cb: () => void) => unknown;
	};
	if (!reduce && doc.startViewTransition) {
		doc.startViewTransition(() => applyTheme(theme));
	} else {
		applyTheme(theme);
	}
}

/** Alterna Sistema, Claro y Oscuro. La eleccion se guarda en localStorage. */
export function ThemeToggle() {
	const t = useTranslations("Theme");
	const [theme, setTheme] = useStored<ThemeChoice>(
		readTheme,
		writeTheme,
		"system",
	);
	const next = nextTheme(theme);
	return (
		<IconButton
			variant="dark"
			icon={ICON[theme]}
			side="bottom"
			label={t("change", { current: t(theme), next: t(next) })}
			onClick={() => {
				applyThemeAnimated(next);
				setTheme(next);
			}}
		/>
	);
}
