"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { compHref } from "@/lib/competitions";
import { argentinaDayKey, resolveToday } from "@/lib/fixture/days";
import { Link, useRouter } from "@/lib/i18n";

/**
 * Pagina `/fixture/dia`: resuelve "hoy" (hora de Argentina) en el cliente y
 * redirige. Sin JavaScript queda un enlace al dia por defecto del servidor.
 */
export function TodayRedirect({
	days,
	fallback,
	compKey,
}: {
	days: string[];
	fallback: string;
	compKey: string;
}) {
	const t = useTranslations("Fixture");
	const router = useRouter();
	useEffect(() => {
		const target = resolveToday(days, argentinaDayKey()) ?? fallback;
		router.replace(compHref(compKey, "fixture", "dia", target));
	}, [days, fallback, router, compKey]);
	return (
		<p role="status" className="text-muted">
			{t("redirecting")}{" "}
			<Link
				href={compHref(compKey, "fixture", "dia", fallback)}
				className="font-semibold underline"
			>
				{t("redirectFallback")}
			</Link>
		</p>
	);
}
