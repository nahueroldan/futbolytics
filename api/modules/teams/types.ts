export interface TeamWithTranslations {
	id: string;
	slug: string;
	short_code: string;
	country_code: string;
	founded_year: number | null;
	stadium_name: string | null;
	stadium_capacity: number | null;
	logo_url: string | null;
	name: string;
	short_name: string | null;
	translations: {
		locale: string;
		name: string;
		short_name: string | null;
	}[];
}
