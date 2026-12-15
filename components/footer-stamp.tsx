"use client";

import { useLocale, useTranslations } from "next-intl";
import { competitionKey } from "@/lib/competitions";
import { formatStamp } from "@/lib/format";
import { useCompetition } from "./competition-provider";

/**
 * "Datos actualizados al ..." de la competencia mostrada. El servidor manda el
 * ultimo sync exitoso de CADA competencia publica (`stamps`, clave de catalogo
 * -> ISO o null) y aca se elige el de la competencia actual: en una ruta de
 * competencia el HTML estatico ya es el correcto; en las globales (equipos, 404)
 * vale la guardada. Sin sync registrado de esa competencia no se muestra nada.
 */
export function FooterStamp({
	stamps,
}: {
	stamps: Record<string, string | null>;
}) {
	const t = useTranslations("Footer");
	const locale = useLocale();
	const { competition } = useCompetition();
	const syncedAt = competition ? stamps[competitionKey(competition)] : null;
	if (!syncedAt) return null;
	return (
		<p className="text-pretty leading-relaxed">
			{t("dataAsOf")}{" "}
			<span className="whitespace-nowrap">
				<time dateTime={syncedAt} className="num font-medium text-chalk">
					{formatStamp(syncedAt, locale)}
				</time>{" "}
				{t("tzNote")}
			</span>
		</p>
	);
}
