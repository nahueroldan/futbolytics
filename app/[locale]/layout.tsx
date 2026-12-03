import type { Metadata, Viewport } from "next";
import { Anton, Archivo, JetBrains_Mono, Montserrat } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import {
	getMessages,
	getTranslations,
	setRequestLocale,
} from "next-intl/server";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { CompetitionProvider } from "@/components/competition-provider";
import { SettingsMenu } from "@/components/settings-menu";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { routing } from "@/lib/i18n";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

/** Autohospedada en build; una sola fuente variable (latin) cubre todos los pesos. */
const montserrat = Montserrat({
	subsets: ["latin"],
	display: "swap",
	variable: "--font-montserrat",
});

/**
 * Solo para el numero grande de las tarjetas de lideres (cursiva semibold):
 * un unico peso (600) en italica, sin preload para no pesar en las paginas que
 * no la usan. La familia que genera next/font es distinta de la normal, por eso
 * va en su propia variable.
 */
const montserratItalic = Montserrat({
	subsets: ["latin"],
	style: "italic",
	weight: "600",
	display: "swap",
	preload: false,
	variable: "--font-montserrat-italic",
});

/**
 * Tipografias de las cartas de /equipos (.font-card-display, .font-card-mono,
 * .font-card-title en globals.css). Autohospedadas en build y sin preload: solo
 * las usa esa seccion, no pesan en el resto de las paginas.
 */
const anton = Anton({
	subsets: ["latin"],
	weight: "400",
	display: "swap",
	preload: false,
	variable: "--font-anton",
});
const jetbrainsMono = JetBrains_Mono({
	subsets: ["latin"],
	display: "swap",
	preload: false,
	variable: "--font-mono-stats",
});
/** Variable con eje de ancho (wdth): nombres y titulos de carta en condensada. */
const archivo = Archivo({
	subsets: ["latin"],
	axes: ["wdth"],
	display: "swap",
	preload: false,
	variable: "--font-archivo",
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
			className={`${montserrat.variable} ${montserratItalic.variable} ${anton.variable} ${jetbrainsMono.variable} ${archivo.variable}`}
			suppressHydrationWarning
		>
			<head>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: script constante, evita el flash de tema
					dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
				/>
			</head>
			<body className="antialiased">
				<NextIntlClientProvider messages={messages}>
					<CompetitionProvider>
						<a
							href="#contenido"
							className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
						>
							{t("skip")}
						</a>
						<SiteHeader />
						{/* Flotante (position: fixed): en el DOM va tras el encabezado para llegar con pocos Tab y no despues de todo el contenido. */}
						<SettingsMenu />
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
