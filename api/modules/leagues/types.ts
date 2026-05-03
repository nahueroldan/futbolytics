export interface LeagueWithTranslations {
	id: string;
	slug: string;
	country_code: string;
	tier: number;
	type: "league" | "cup";
	logo_url: string | null;
	name: string;
	description: string | null;
	translations: {
		locale: string;
		name: string;
		description: string | null;
	}[];
}
