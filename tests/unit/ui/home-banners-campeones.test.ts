import { describe, expect, it } from "vitest";
import { buildBracket } from "@/lib/analytics/bracket";
import type { Match, TeamRef } from "@/lib/data/types";
import {
	type BannerRef,
	bannerColumns,
	bannerRefs,
	favoriteBannerCss,
	type TournamentBanner,
	tournamentBanners,
	visibleBanners,
	visibleLeaders,
} from "@/lib/ui/home-banners";

const team = (slug: string): TeamRef => ({ slug, name: slug }) as TeamRef;

const champ = (tournament: "apertura" | "clausura", slug: string) =>
	({
		tournament,
		champion: {
			team: team(slug),
			rival: team("x"),
			goalsFor: 2,
			goalsAgainst: 1,
			penalties: null,
		},
	}) satisfies TournamentBanner;

const apertura = champ("apertura", "belgrano");
const clausura = champ("clausura", "river");
const hero = {
	kind: "champion" as const,
	team: team("boca"),
	points: 40,
	played: 20,
	margin: null,
};
const leaders = [
	{ zone: "A", team: team("boca"), points: 30, played: 15 },
	{ zone: "B", team: team("river"), points: 28, played: 15 },
];

let n = 0;
function match(
	round: number,
	home: string,
	away: string,
	score?: [number, number],
): Match {
	n++;
	return {
		id: `p${n}`,
		date: `2026-11-${String(10 + n).padStart(2, "0")}T20:00:00.000Z`,
		status: score ? "finished" : "scheduled",
		homeId: home,
		awayId: away,
		home: team(home),
		away: team(away),
		homeScore: score ? score[0] : null,
		awayScore: score ? score[1] : null,
		round,
	} as unknown as Match;
}

describe("campeones de torneo en el inicio", () => {
	it("tournamentBanners: solo los torneos con final decidida, en el orden recibido", () => {
		const terminado = buildBracket([
			match(3, "a", "b", [1, 0]),
			match(3, "c", "d", [1, 0]),
			match(4, "a", "c", [2, 0]),
		]);
		const enCurso = buildBracket([match(4, "e", "f")]);
		expect(
			tournamentBanners([
				{ tournament: "apertura", bracket: terminado },
				{ tournament: "clausura", bracket: enCurso },
			]).map((b) => [b.tournament, b.champion.team.slug]),
		).toEqual([["apertura", "a"]]);
		expect(
			tournamentBanners([
				{ tournament: "apertura", bracket: enCurso },
				{ tournament: "clausura", bracket: buildBracket<Match>([]) },
			]),
		).toEqual([]);
		expect(tournamentBanners([])).toEqual([]);
	});

	it("bannerRefs: Apertura, Clausura, el principal y despues las zonas", () => {
		expect(
			bannerRefs(hero, leaders, [apertura, clausura]).map((r) => [
				r.key,
				r.kind,
				r.slug,
			]),
		).toEqual([
			["torneo-apertura", "tournament", "belgrano"],
			["torneo-clausura", "tournament", "river"],
			["hero", "hero", "boca"],
			["zone-A", "leader", "boca"],
			["zone-B", "leader", "river"],
		]);
	});

	it("bannerRefs sin campeones de torneo queda como siempre", () => {
		expect(bannerRefs(hero, leaders)).toEqual(bannerRefs(hero, leaders, []));
		expect(bannerRefs(hero, leaders).map((r) => r.key)).toEqual([
			"hero",
			"zone-A",
			"zone-B",
		]);
	});

	it("con campeon de liga y dos campeones de torneo: 3 banners (las zonas siguen ocultas)", () => {
		const refs = bannerRefs(hero, visibleLeaders(hero, leaders), [
			apertura,
			clausura,
		]);
		expect(refs.map((r) => r.key)).toEqual([
			"torneo-apertura",
			"torneo-clausura",
			"hero",
		]);
	});

	it("visibleBanners: el favorito campeon de torneo y de liga saca los dos banners", () => {
		const refs = bannerRefs(hero, [], [champ("apertura", "boca"), clausura]);
		expect(visibleBanners(refs, "boca").map((r) => r.key)).toEqual([
			"torneo-clausura",
		]);
		expect(visibleBanners(refs, "river").map((r) => r.key)).toEqual([
			"torneo-apertura",
			"hero",
		]);
		expect(visibleBanners(refs, "otro")).toHaveLength(3);
	});

	it("bannerColumns: el principal es el mas ancho, minimo 3 y maximo 4 columnas", () => {
		expect(bannerColumns(bannerRefs(hero, leaders))).toBe("1.2fr 1fr 1fr");
		expect(bannerColumns(bannerRefs(hero, [], [apertura, clausura]))).toBe(
			"1fr 1fr 1.2fr",
		);
		expect(bannerColumns(bannerRefs(hero, [], [apertura]))).toBe(
			"1fr 1.2fr 1fr",
		);
		expect(bannerColumns(bannerRefs(hero, leaders, [apertura]))).toBe(
			"1fr 1.2fr 1fr 1fr",
		);
		expect(bannerColumns(bannerRefs(hero, leaders, [apertura, clausura]))).toBe(
			"1fr 1fr 1.2fr 1fr",
		);
		expect(bannerColumns(bannerRefs(hero, []))).toBe("1.2fr 1fr 1fr");
		expect(bannerColumns([])).toBe("1fr 1fr 1fr");
	});

	it("favoriteBannerCss: --bnr-cols y --bnr-rest cuentan los campeones de torneo", () => {
		const css = favoriteBannerCss(bannerRefs(hero, [], [apertura, clausura]));
		expect(css).toContain(".bnr{--bnr-rest:3;--bnr-k:1;}");
		expect(css).toContain(".bnr{--bnr-cols:1fr 1fr 1.2fr;}");
		expect(css).toContain(
			'html[data-fav-team="belgrano"] .bnr>li[data-team="belgrano"]:not(.bnr-fav){display:none;}',
		);
		// Con 2 banners restantes el favorito recalcula hueco y escala (--bnr-k).
		expect(css).toContain(
			'html[data-fav-team="belgrano"] .bnr{--bnr-rest:2;--bnr-k:1.45;}',
		);
		// Favorito campeon de Clausura y de liga: queda solo Apertura.
		const uno = favoriteBannerCss(
			bannerRefs(hero, [], [apertura, champ("clausura", "boca")]),
		);
		expect(uno).toContain(
			'html[data-fav-team="boca"] .bnr{--bnr-rest:1;--bnr-k:2.1;}',
		);
	});

	it("favoriteBannerCss: movil, una tira impar de banners chicos ocupa las dos columnas", () => {
		// Solo Apertura + principal: Apertura queda sola en su fila, aun sin favorito.
		const solo = favoriteBannerCss(bannerRefs(hero, [], [apertura]));
		expect(solo).toContain(
			'@media (max-width:639px){.bnr>li[data-banner="torneo-apertura"]{grid-column:1/-1;}}',
		);
		// Dos campeones de torneo: van de a dos, sin regla de ancho.
		const par = favoriteBannerCss(bannerRefs(hero, [], [apertura, clausura]));
		expect(par).not.toContain("@media (max-width:639px){.bnr>li");
		// Con el favorito campeon de Apertura queda Clausura sola: ocupa todo el ancho.
		const fav = favoriteBannerCss(
			bannerRefs(hero, [], [champ("apertura", "boca"), clausura]),
		);
		expect(fav).toContain(
			'@media (max-width:639px){html[data-fav-team="boca"] .bnr>li[data-banner="torneo-clausura"]{grid-column:1/-1;}}',
		);
		// Campeon de torneo y zonas sin principal en medio: forman una sola tira.
		const refs: BannerRef[] = [
			{ key: "torneo-apertura", kind: "tournament", slug: "a" },
			{ key: "zone-A", kind: "leader", slug: "b" },
			{ key: "zone-B", kind: "leader", slug: "c" },
		];
		expect(favoriteBannerCss(refs)).toContain(
			'li[data-banner="zone-B"]{grid-column:1/-1;}',
		);
	});
});
