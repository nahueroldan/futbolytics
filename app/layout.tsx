import { Geist } from "next/font/google";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SplashScreen } from "@/app/components/splash-screen";
import { ThemeProvider } from "@/app/components/theme-provider";

const geist = Geist({
	subsets: ["latin"],
	variable: "--font-geist",
});

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="es" suppressHydrationWarning>
			<body className={`${geist.variable} font-sans antialiased`}>
				<SplashScreen>
					<ThemeProvider>{children}</ThemeProvider>
				</SplashScreen>
			</body>
		</html>
	);
}
