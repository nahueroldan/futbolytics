import { getRequestConfig } from "next-intl/server";
import { routing } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n";

export default getRequestConfig(async ({ requestLocale }) => {
  const awaited = await requestLocale;
  const locale: Locale =
    awaited && routing.locales.includes(awaited as Locale)
      ? (awaited as Locale)
      : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
