"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { argentinaDayKey, resolveToday } from "@/lib/fixture/days";
import { Link, useRouter } from "@/lib/i18n";

/**
 * Pagina `/fixture/dia`: resuelve "hoy" (hora de Argentina) en el cliente y
 * redirige. Sin JavaScript queda un enlace al dia por defecto del servidor.
 */
export function TodayRedirect({
	days,
	fallback,
}: {
	days: string[];
	fallback: string;
}) {
	const t = useTranslations("Fixture");
	const router = useRouter();
	useEffect(() => {
		const target = resolveToday(days, argentinaDayKey()) ?? fallback;
		router.replace(`/fixture/dia/${target}`);
	}, [days, fallback, router]);
	return (
		<p role="status" className="text-muted">
			{t("redirecting")}{" "}
			<Link
				href={`/fixture/dia/${fallback}`}
				className="font-semibold underline"
			>
				{t("redirectFallback")}
			</Link>
		</p>
	);
}
