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

/** Script inline para el <head>: aplica data-theme antes de pintar. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
