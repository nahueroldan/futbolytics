import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import {
	getMessages,
	getTranslations,
	setRequestLocale,
} from "next-intl/server";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { routing } from "@/lib/i18n";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

type Props = {
	children: ReactNode;
	params: Promise<{ locale: string }>;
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
		icons: { icon: "/logos/logo-ball.png", apple: "/logos/logo-ball.png" },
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
		<html lang={locale} suppressHydrationWarning>
			<head>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: script constante, evita el flash de tema
					dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
				/>
				<link rel="preconnect" href="https://fonts.googleapis.com" />
				<link
					rel="preconnect"
					href="https://fonts.gstatic.com"
					crossOrigin="anonymous"
				/>
				<link
					href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..900&family=Instrument+Sans:wght@400..700&display=swap"
					rel="stylesheet"
				/>
			</head>
			<body className="antialiased">
				<NextIntlClientProvider messages={messages}>
					<a
						href="#contenido"
						className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
					>
						{t("skip")}
					</a>
					<SiteHeader />
					<main id="contenido" className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
						{children}
					</main>
					<SiteFooter />
				</NextIntlClientProvider>
			</body>
		</html>
	);
}
