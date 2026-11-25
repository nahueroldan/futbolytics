"use client";

import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { Link } from "@/lib/i18n";

/**
 * 404 de la vista por dia: fecha invalida o sin partidos. Es un componente
 * cliente a proposito: lee el idioma del provider y no fuerza render dinamico.
 */
export default function FixtureDayNotFound() {
	const t = useTranslations("Fixture");
	return (
		<div className="space-y-5">
			<EmptyState title={t("dayNotFoundTitle")} body={t("dayNotFoundBody")} />
			<Link href="/fixture/dia" className="pill-link no-underline">
				{t("goToday")}
			</Link>
		</div>
	);
}
