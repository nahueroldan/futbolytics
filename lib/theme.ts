import { readStored, writeStored } from "@/lib/storage";

export const THEME_KEY = "futbolytics:theme";
export const THEMES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEMES)[number];

export function parseTheme(raw: string | null): ThemeChoice {
	return raw === "light" || raw === "dark" ? raw : "system";
}

export function readTheme(
	storage: Pick<Storage, "getItem"> | null | undefined,
): ThemeChoice {
	return parseTheme(readStored(storage, THEME_KEY));
}

/** "system" borra la preferencia guardada. */
export function writeTheme(
	storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
	theme: ThemeChoice,
): boolean {
	return writeStored(storage, THEME_KEY, theme === "system" ? null : theme);
}

export function nextTheme(theme: ThemeChoice): ThemeChoice {
	return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
}

export function applyTheme(theme: ThemeChoice) {
	const root = document.documentElement;
	if (theme === "system") root.removeAttribute("data-theme");
	else root.setAttribute("data-theme", theme);
}

/** Cambia el tema con un crossfade del navegador (View Transitions) si hay y no hay reduced-motion. */
export function applyThemeAnimated(theme: ThemeChoice) {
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

/** Script inline para el <head>: aplica data-theme antes de pintar. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
