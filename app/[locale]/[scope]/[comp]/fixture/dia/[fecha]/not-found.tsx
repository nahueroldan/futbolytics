"use client";

import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { compHref, DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import { Link } from "@/lib/i18n";

/**
 * 404 de la vista por dia: fecha invalida o sin partidos. Es un componente
 * cliente a proposito: lee el idioma del provider y no fuerza render dinamico.
 */
export default function FixtureDayNotFound() {
	const t = useTranslations("Fixture");
	const { scope, comp } = useParams<{ scope?: string; comp?: string }>();
	const compKey = scope && comp ? `${scope}/${comp}` : DEFAULT_COMPETITION_KEY;
	return (
		<div className="space-y-5">
			<EmptyState title={t("dayNotFoundTitle")} body={t("dayNotFoundBody")} />
			<Link
				href={compHref(compKey, "fixture", "dia")}
				className="pill-link no-underline"
			>
				{t("goToday")}
			</Link>
		</div>
	);
}
