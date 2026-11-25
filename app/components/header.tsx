import Image from "next/image";
import { getCurrentLeague } from "@/app/lib/data";
import { Badge } from "@/components/ui/badge";

/**
 * Convert an ISO 3166-1 alpha-2 country code to a flag emoji.
 * E.g. "AR" → "🇦🇷"
 */
function countryCodeToFlag(code: string): string {
	const upper = code.toUpperCase();
	let flag = "";
	for (const char of upper) {
		if (char < "A" || char > "Z") continue;
		flag += String.fromCodePoint(
			0x1f1e6 + char.charCodeAt(0) - "A".charCodeAt(0),
		);
	}
	return flag;
}

export async function Header() {
	const current = await getCurrentLeague();

	const leagueName = current?.league.name ?? "Liga Profesional Argentina";
	const leagueLogo = current?.league.logo_url;
	const countryFlag = current
		? countryCodeToFlag(current.league.country_code)
		: "";
	const seasonLabel = current?.season
		? `Temporada ${current.season.year_start}/${current.season.year_end}`
		: "";

	return (
		<header className="sticky top-0 z-30 items-center justify-between px-4 lg:px-8 py-4 border-b border-white/5 bg-sidebar backdrop-blur-md shadow-md shadow-black/20 hidden lg:flex">
			{/* Left: spacer for centering */}
			<div className="w-32 shrink-0" />

			{/* Center: league logo + league name */}
			<div className="flex items-center gap-2">
				{leagueLogo ? (
					<Image
						src={leagueLogo}
						width={24}
						height={24}
						alt={leagueName}
						className="object-contain"
					/>
				) : (
					<div className="size-6 rounded-full bg-sidebar-primary/20 flex items-center justify-center text-xs font-bold text-sidebar-primary">
						{leagueName.charAt(0)}
					</div>
				)}
				<h2 className="text-lg font-bold italic text-white">{leagueName}</h2>
			</div>

			{/* Right: season badge with country flag */}
			{countryFlag && seasonLabel && (
				<Badge className="gap-1.5 px-3 py-1 text-sm bg-white/10 text-white border-0">
					<span aria-hidden="true">{countryFlag}</span>
					<span>{seasonLabel}</span>
				</Badge>
			)}
		</header>
	);
}
