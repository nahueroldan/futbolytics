import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import {
	CompetitionHome,
	competitionHomeMetadata,
} from "@/components/competition-home";
import { getDefaultCompetitionEntry } from "@/lib/competitions";

export const revalidate = 21600;

type Props = { params: Promise<{ locale: string }> };

/**
 * `/{locale}`: el inicio de la competencia por defecto (la Liga Profesional). El
 * de las demas competencias vive en `/{locale}/{scope}/{comp}`.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { locale } = await params;
	return competitionHomeMetadata(locale, getDefaultCompetitionEntry());
}

export default async function HomePage({ params }: Props) {
	const { locale } = await params;
	setRequestLocale(locale);
	return <CompetitionHome competition={getDefaultCompetitionEntry()} />;
}
