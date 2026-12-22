import { describe, expect, it } from "vitest";
import { type BracketMatch, buildBracket } from "@/lib/analytics/bracket";
import { tournamentChampion } from "@/lib/analytics/champion";
import { COMPETITIONS } from "@/lib/competitions";
import type { StandingRow, TeamRef } from "@/lib/data/types";
import {
	cupBannerRefs,
	favoriteBannerCss,
	favoriteGateScript,
	favoriteStats,
} from "@/lib/ui/home-banners";
import {
	HOME_PROFILES,
	homeFormatOf,
	homeProfileOf,
	homeSectionsToShow,
} from "@/lib/ui/home-format";

const ref = (id: string): TeamRef => ({
	id,
	slug: id,
	name: id.toUpperCase(),
	shortCode: null,
});

type M = BracketMatch & { home: TeamRef; away: TeamRef };

let n = 0;
function final(home: string, away: string, score?: [number, number]): M {
	n++;
	return {
		id: `f${n}`,
		date: "2026-11-28T20:00:00.000Z",
		status: score ? "finished" : "scheduled",
		homeId: home,
		awayId: away,
		home: ref(home),
		away: ref(away),
		homeScore: score ? score[0] : null,
		awayScore: score ? score[1] : null,
		round: 4,
	};
}
const semis = () =>
	[
		["a", "b", [1, 0]],
		["c", "d", [2, 1]],
	].map(([h, a, s], i) => ({
		...final(h as string, a as string, s as [number, number]),
		round: 3,
		id: `s${i}`,
	}));

const LPF = COMPETITIONS.find((c) => c.slug === "liga-profesional");
const COPA = COMPETITIONS.find((c) => c.slug === "libertadores");

describe("formato del inicio por competencia", () => {
	it("la liga es league-with-playoffs y la Libertadores cup-groups-knockout", () => {
		expect(LPF && homeFormatOf(LPF)).toBe("league-with-playoffs");
		expect(COPA && homeFormatOf(COPA)).toBe("cup-groups-knockout");
	});
	it("toda competencia del catalogo tiene un perfil de inicio", () => {
		for (const c of COMPETITIONS) {
			expect(HOME_PROFILES[homeFormatOf(c)]).toBe(homeProfileOf(c));
		}
	});
	it("la liga admite campeones de torneo, lider anual y lideres de zona; la copa solo su campeon", () => {
		expect(HOME_PROFILES["league-with-playoffs"].banners).toEqual({
			tournamentChampions: true,
			leagueHero: true,
			zoneLeaders: true,
			cupChampion: false,
		});
		expect(HOME_PROFILES["cup-groups-knockout"].banners).toEqual({
			tournamentChampions: false,
			leagueHero: false,
			zoneLeaders: false,
			cupChampion: true,
		});
		expect(HOME_PROFILES["league-with-playoffs"].standings).toBe("zones");
		expect(HOME_PROFILES["cup-groups-knockout"].standings).toBe("groups");
	});
	it("division: zones-knockout, por zonas y sin ningun banner de campeon", () => {
		expect(homeFormatOf({ format: "division" })).toBe("zones-knockout");
		expect(homeProfileOf({ format: "division" })).toBe(
			HOME_PROFILES["zones-knockout"],
		);
		expect(HOME_PROFILES["zones-knockout"].standings).toBe("zones");
		expect(HOME_PROFILES["zones-knockout"].banners).toEqual({
			tournamentChampions: false,
			leagueHero: false,
			zoneLeaders: false,
			cupChampion: false,
		});
	});
});

describe("homeSectionsToShow", () => {
	const copa = HOME_PROFILES["cup-groups-knockout"];
	it("orden: banners, llaves, posiciones, proximos, ultimos", () => {
		expect(copa.sections).toEqual([
			"banners",
			"bracket",
			"standings",
			"upcoming",
			"recent",
		]);
		expect(
			homeSectionsToShow(copa, { bracket: true, standings: true }),
		).toEqual(copa.sections);
	});
	it("sin eliminatorias o sin grupos esas secciones no se muestran", () => {
		expect(homeSectionsToShow(copa, { standings: true })).toEqual([
			"banners",
			"standings",
			"upcoming",
			"recent",
		]);
		expect(homeSectionsToShow(copa, {})).toEqual([
			"banners",
			"upcoming",
			"recent",
		]);
	});
});

describe("banner del campeon de la copa", () => {
	it("final decidida: un solo banner de campeon, el ganador de la final", () => {
		const champion = tournamentChampion(
			buildBracket([...semis(), final("a", "c", [1, 0])]),
		);
		expect(cupBannerRefs(champion)).toEqual([
			{ key: "copa", kind: "champion", slug: "a" },
		]);
	});
	it("final por jugar o sin cuadro: sin banner", () => {
		expect(
			cupBannerRefs(
				tournamentChampion(buildBracket([...semis(), final("a", "c")])),
			),
		).toEqual([]);
		expect(cupBannerRefs(tournamentChampion(buildBracket([])))).toEqual([]);
	});
	it("con favorito, el campeon que es el favorito se oculta (una sola regla)", () => {
		const css = favoriteBannerCss(
			[{ key: "copa", kind: "champion", slug: "palmeiras" }],
			{ cols: "minmax(0, 24rem)" },
		);
		expect(css).toContain(".bnr{--bnr-cols:minmax(0, 24rem);}");
		expect(css).toContain(
			'html[data-fav-team="palmeiras"] .bnr>li[data-team="palmeiras"]:not(.bnr-fav){display:none;}',
		);
	});
});

describe("favorito en el inicio de la copa", () => {
	const row = (slug: string, group: string, position: number): StandingRow => ({
		position,
		team: ref(slug),
		points: 10,
		played: 5,
		won: 3,
		drawn: 1,
		lost: 1,
		goalsFor: 8,
		goalsAgainst: 4,
		goalDifference: 4,
		group,
		form: [],
		tieUnresolved: false,
	});
	it("la carta sale de las filas de grupos: grupo y posicion, sin tabla anual", () => {
		const stats = favoriteStats(
			[row("boca", "A", 1), row("palmeiras", "B", 2)],
			[],
		);
		expect(Object.keys(stats).sort()).toEqual(["boca", "palmeiras"]);
		expect(stats.palmeiras).toMatchObject({
			zone: { name: "B", position: 2 },
			annualPosition: null,
			points: 10,
		});
	});
	it("un favorito que no juega la copa no tiene carta", () => {
		expect(favoriteStats([row("boca", "A", 1)], []).belgrano).toBeUndefined();
	});
	it("el script de la puerta deja pasar solo a los equipos del inicio y valida los slugs", () => {
		const script = favoriteGateScript([
			"boca",
			'x"};alert(1)//',
			"river-plate",
		]);
		expect(script).toContain('"boca":1');
		expect(script).toContain('"river-plate":1');
		expect(script).not.toContain("alert");
		expect(script).toContain('removeAttribute("data-fav")');
	});
});
