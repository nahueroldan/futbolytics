import type { Metadata, Viewport } from "next";
import { Anton, Archivo, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import {
	getMessages,
	getTranslations,
	setRequestLocale,
} from "next-intl/server";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { BottomNav } from "@/components/bottom-nav";
import { CompetitionProvider } from "@/components/competition-provider";
import { SettingsMenu } from "@/components/settings-menu";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TeamThemeSync } from "@/components/team-theme-sync";
import { routing } from "@/lib/i18n";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { HOME_LAYOUT_INIT_SCRIPT } from "@/lib/ui/home-layout";
import { TEAM_THEME_INIT_SCRIPT } from "@/lib/ui/team-theme";

/**
 * Tipografias del sitio, autohospedadas en build por next/font (con las metricas
 * de fallback ajustadas: size-adjust, sin salto de layout).
 * - Archivo: fuente base de texto y UI. Variable con ejes wght y wdth (los
 *   titulos usan la version expandida con font-stretch). Preload.
 * - Anton: titulos de pagina y numeros grandes (.t-hero/.t-page/.t-stat/.t-kpi,
 *   marcadores). Se usa en el inicio (banners): preload.
 * - JetBrains Mono: cifras de tablas, fechas, horas y etiquetas (.num/.eyebrow).
 *   Se usa en el inicio: preload.
 * Cada una expone su variable CSS (--font-archivo, --font-anton, --font-mono-stats).
 */
const archivo = Archivo({
	subsets: ["latin"],
	axes: ["wdth"],
	display: "swap",
	variable: "--font-archivo",
});
const anton = Anton({
	subsets: ["latin"],
	weight: "400",
	display: "swap",
	variable: "--font-anton",
});
const jetbrainsMono = JetBrains_Mono({
	subsets: ["latin"],
	display: "swap",
	variable: "--font-mono-stats",
});

type Props = {
	children: ReactNode;
	params: Promise<{ locale: string }>;
};

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#062a1c" },
		{ media: "(prefers-color-scheme: dark)", color: "#04140d" },
	],
};

export function generateStaticParams() {
	return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
	params,
}: Pick<Props, "params">): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: "Meta" });
	// TODO: sin SITE_URL (dominio no definido) no se declara metadataBase.
	const site = process.env.SITE_URL;
	return {
		...(site ? { metadataBase: new URL(site) } : {}),
		title: { default: t("siteTitle"), template: `%s | ${t("siteName")}` },
		description: t("siteDescription"),
		// Iconos: app/icon.png y app/apple-icon.png (convencion de archivos de Next).
		// Sin SITE_URL no hay dominio absoluto para la imagen OG: no se declara.
		...(site
			? {
					openGraph: {
						title: t("siteTitle"),
						description: t("siteDescription"),
						siteName: t("siteName"),
						type: "website",
						images: [
							{
								url: "/og/futbolytics-og.png",
								width: 1200,
								height: 630,
								alt: t("siteName"),
							},
						],
					},
					twitter: {
						card: "summary_large_image",
						images: ["/og/futbolytics-og.png"],
					},
				}
			: {}),
	};
}

export default async function LocaleLayout({ children, params }: Props) {
	const { locale } = await params;

	if (!routing.locales.includes(locale as "en" | "es")) {
		notFound();
	}
	setRequestLocale(locale);
	const messages = await getMessages();
	const t = await getTranslations({ locale, namespace: "Nav" });

	return (
		<html
			lang={locale}
			className={`${archivo.variable} ${anton.variable} ${jetbrainsMono.variable}`}
			suppressHydrationWarning
		>
			<head>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: script constante, evita el flash de tema
					dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
				/>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: script constante, aplica la distribucion del inicio antes de pintar
					dangerouslySetInnerHTML={{ __html: HOME_LAYOUT_INIT_SCRIPT }}
				/>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: script constante, aplica el tema del equipo favorito antes de pintar
					dangerouslySetInnerHTML={{ __html: TEAM_THEME_INIT_SCRIPT }}
				/>
			</head>
			<body className="antialiased">
				<NextIntlClientProvider messages={messages}>
					<CompetitionProvider>
						<TeamThemeSync />
						<a
							href="#contenido"
							className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
						>
							{t("skip")}
						</a>
						<SiteHeader />
						{/* Flotante (position: fixed): en el DOM va tras el encabezado para llegar con pocos Tab y no despues de todo el contenido. */}
						<SettingsMenu />
						{/* Navegacion movil (<1024px): barra flotante inferior; el menu superior solo existe desde 1024px. */}
						<BottomNav />
						<main
							id="contenido"
							className="page-enter mx-auto max-w-6xl pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-8 sm:py-12"
						>
							{children}
						</main>
						<SiteFooter />
					</CompetitionProvider>
				</NextIntlClientProvider>
			</body>
		</html>
	);
}
