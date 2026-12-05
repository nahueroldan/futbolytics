import { writeFileSync } from "node:fs";
import { getTeamColors, teamColorSlugs } from "../lib/teams";
import { teamThemesCss } from "../lib/ui/team-theme";

// Uso: npm run themes:build  (regenera app/team-themes.css desde lib/teams/colors.json)
const teams = Object.fromEntries(
	teamColorSlugs().map((slug) => [slug, getTeamColors(slug)]),
);
writeFileSync("app/team-themes.css", teamThemesCss(teams));
console.log(`app/team-themes.css: ${Object.keys(teams).length} equipos`);
