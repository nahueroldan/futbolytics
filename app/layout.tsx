import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SplashScreen } from "@/app/components/splash-screen";
import { ThemeProvider } from "@/app/components/theme-provider";

export const metadata: Metadata = {
	icons: {
		icon: "/logos/logo-ball.png",
		apple: "/logos/logo-ball.png",
	},
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="es" suppressHydrationWarning>
			<head>
				<link
					href="https://fonts.googleapis.com/css2?family=Geom:ital,wght@0,300..900;1,300..900&display=swap"
					rel="stylesheet"
				/>
			</head>
			<body className="font-sans antialiased">
				<SplashScreen>
					<ThemeProvider>{children}</ThemeProvider>
				</SplashScreen>
			</body>
		</html>
	);
}
