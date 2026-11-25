"use client";

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";

type ThemeColor = "green" | "blue" | "red" | "purple" | "orange" | "dark-gold";

interface ThemeContextValue {
	color: ThemeColor;
	setColor: (c: ThemeColor) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
	const ctx = useContext(ThemeContext);
	if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
	return ctx;
}

const palettes: Record<ThemeColor, Record<string, string>> = {
	green: {
		"--sidebar": "#2c5f4e",
		"--sidebar-accent": "#3a6b5a",
		"--sidebar-primary": "#7bdc93",
		"--primary": "#22c55e",
		"--accent": "#dcfce7",
	},
	blue: {
		"--sidebar": "#1e3a5f",
		"--sidebar-accent": "#2a4a6f",
		"--sidebar-primary": "#60a5fa",
		"--primary": "#3b82f6",
		"--accent": "#dbeafe",
	},
	red: {
		"--sidebar": "#7f1d1d",
		"--sidebar-accent": "#991b1b",
		"--sidebar-primary": "#f87171",
		"--primary": "#ef4444",
		"--accent": "#fee2e2",
	},
	purple: {
		"--sidebar": "#581c87",
		"--sidebar-accent": "#6b21a8",
		"--sidebar-primary": "#c084fc",
		"--primary": "#a855f7",
		"--accent": "#f3e8ff",
	},
	orange: {
		"--sidebar": "#7c2d12",
		"--sidebar-accent": "#9a3412",
		"--sidebar-primary": "#fb923c",
		"--primary": "#f97316",
		"--accent": "#ffedd5",
	},
	"dark-gold": {
		"--sidebar": "#1a1a1a",
		"--sidebar-accent": "#2a2a2a",
		"--sidebar-primary": "#fbbf24",
		"--primary": "#f59e0b",
		"--accent": "#fef3c7",
	},
};

function applyPalette(color: ThemeColor) {
	const root = document.documentElement;
	const palette = palettes[color];
	for (const [key, value] of Object.entries(palette)) {
		root.style.setProperty(key, value);
	}
}

export function ThemeProvider({ children }: { children: ReactNode }) {
	const [color, setColorState] = useState<ThemeColor>("green");
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
		const saved = localStorage.getItem(
			"futbolytics-theme",
		) as ThemeColor | null;
		if (saved && palettes[saved]) {
			setColorState(saved);
			applyPalette(saved);
		} else {
			applyPalette("green");
		}
	}, []);

	const setColor = (c: ThemeColor) => {
		setColorState(c);
		localStorage.setItem("futbolytics-theme", c);
		applyPalette(c);
	};

	// Prevent flash by not rendering children until mounted
	if (!mounted) {
		return <>{children}</>;
	}

	return (
		<ThemeContext.Provider value={{ color, setColor }}>
			{children}
		</ThemeContext.Provider>
	);
}
