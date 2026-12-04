import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import type { LineupPlayer, TeamLineup, TeamRef } from "@/lib/data";
import { formatShortDay } from "@/lib/format";
import { getTeamColors } from "@/lib/teams";
import { layoutFormation, positionLabel } from "@/lib/ui/lineup-layout";
import { barPaint, patternPaint } from "@/lib/ui/pattern-paint";
import { displayName, type SquadGroupKey } from "@/lib/ui/squad";
import { EmptyState } from "./empty-state";
import { MatchStatIcons } from "./match-stat-icons";
import { PlayerAvatar } from "./player-avatar";
import { TeamBadge } from "./team-badge";

/**
 * Ultima formacion: una cancha vertical (SVG sobrio) con los 11 titulares como
 * cartas chicas, el encabezado con rival, resultado, fecha y formacion, y los
 * suplentes que entraron. Sin fotos: avatar con las bandas del club y la
 * etiqueta de posicion. Server Component, sin JS en el cliente.
 */

const STRIPES = 8;

function Pitch() {
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			viewBox="0 0 100 150"
			preserveAspectRatio="none"
			className="pitch-svg"
		>
			{Array.from({ length: STRIPES }, (_, i) => (
				<rect
					// biome-ignore lint/suspicious/noArrayIndexKey: franjas fijas y decorativas
					key={i}
					x="0"
					y={(150 / STRIPES) * i}
					width="100"
					height={150 / STRIPES}
					className={i % 2 === 0 ? "pitch-band-a" : "pitch-band-b"}
				/>
			))}
			<g className="pitch-line">
				<rect x="3" y="3" width="94" height="144" />
				<line x1="3" y1="75" x2="97" y2="75" />
				<circle cx="50" cy="75" r="12.5" />
				<circle cx="50" cy="75" r="0.8" className="pitch-dot" />
				<rect x="22" y="124.4" width="56" height="22.6" />
				<rect x="37.5" y="139.5" width="25" height="7.5" />
				<path d="M40 124.4 A12.6 12.6 0 0 1 60 124.4" />
				<circle cx="50" cy="132" r="0.8" className="pitch-dot" />
				<rect x="22" y="3" width="56" height="22.6" />
				<rect x="37.5" y="3" width="25" height="7.5" />
				<path d="M40 25.6 A12.6 12.6 0 0 0 60 25.6" />
				<circle cx="50" cy="18" r="0.8" className="pitch-dot" />
			</g>
		</svg>
	);
}

type Translate = Awaited<ReturnType<typeof getTranslations>>;

function statsText(t: Translate, p: LineupPlayer): string[] {
	const out: string[] = [];
	if (p.goals > 0) out.push(t("lineup.goals", { n: p.goals }));
	if (p.assists > 0) out.push(t("lineup.assists", { n: p.assists }));
	if (p.yellowCards > 0) out.push(t("lineup.yellow", { n: p.yellowCards }));
	if (p.redCards > 0) out.push(t("lineup.red", { n: p.redCards }));
	return out;
}

export async function TeamLineupSection({
	team,
	lineup,
	locale,
}: {
	team: TeamRef;
	lineup: TeamLineup | null;
	locale: string;
}) {
	const t = await getTranslations("Team");
	const lang = locale === "en" ? "en" : "es";

	if (!lineup) {
		return (
			<EmptyState
				title={t("lineup.emptyTitle")}
				body={t("lineup.emptyBody", { team: team.name })}
			/>
		);
	}

	const colors = getTeamColors(team.slug);
	const starters = lineup.players.filter((p) => p.isStarter);
	const subs = lineup.players
		.filter((p) => !p.isStarter)
		.sort(
			(a, b) =>
				(a.subbedInMinute ?? Number.POSITIVE_INFINITY) -
				(b.subbedInMinute ?? Number.POSITIVE_INFINITY),
		);
	const spots = layoutFormation(
		starters.map((p) => ({
			id: p.id,
			formationPlace: p.formationPlace,
			positionCode: p.positionCode,
			group: p.group,
		})),
		lineup.formation,
	);
	const byId = new Map(starters.map((p) => [p.id, p]));
	const groupName = (g: SquadGroupKey | null) =>
		t(`lineup.positions.${g ?? "UNK"}`);

	const gf = lineup.goalsFor;
	const ga = lineup.goalsAgainst;
	const result =
		gf === null || ga === null
			? null
			: gf > ga
				? t("lineup.win")
				: gf < ga
					? t("lineup.loss")
					: t("lineup.draw");
	const formation = lineup.formation ?? "—";
	const frameStyle = {
		"--lineup-paint": patternPaint(colors.colors, colors.pattern),
		"--row-paint": barPaint(colors.colors),
	} as CSSProperties;

	return (
		<div className="lineup" style={frameStyle}>
			<header className="lineup-head">
				<div className="lineup-match">
					<TeamBadge
						slug={lineup.rival.slug}
						name={lineup.rival.name}
						shortCode={lineup.rival.shortCode}
						size="sm"
					/>
					<div className="min-w-0">
						<p className="lineup-vs">
							{t("lineup.vs", { rival: lineup.rival.name })}
						</p>
						<p className="lineup-meta num">
							<time dateTime={lineup.date}>
								{formatShortDay(lineup.date, locale)}
							</time>
							{" · "}
							{lineup.isHome ? t("lineup.home") : t("lineup.away")}
						</p>
					</div>
					{gf !== null && ga !== null && result ? (
						<p
							className="lineup-score"
							role="img"
							aria-label={t("lineup.result", { result, gf, ga })}
						>
							<span aria-hidden="true">
								{gf}–{ga}
							</span>
						</p>
					) : null}
				</div>
				<p className="lineup-formation">
					<span className="lineup-formation-label">
						{t("lineup.formation")}
					</span>
					<span className="lineup-formation-value num">{formation}</span>
				</p>
			</header>

			<div className="pitch">
				<Pitch />
				<ol
					className="pitch-players"
					aria-label={t("lineup.pitchLabel", {
						team: team.name,
						rival: lineup.rival.name,
						formation,
					})}
				>
					{spots.map((spot) => {
						const p = byId.get(spot.id);
						if (!p) return null;
						const label = positionLabel(p.positionCode, p.group, lang);
						const name = displayName(p.name, p.shortName);
						const position = `${groupName(p.group)} (${label})`;
						const base =
							p.shirt === null
								? t("lineup.playerNoShirt", {
										name: p.name,
										position,
									})
								: t("lineup.player", {
										name: p.name,
										position,
										shirt: p.shirt,
									});
						const extra = statsText(t, p);
						const style = {
							"--x": spot.x,
							"--y": spot.y,
						} as CSSProperties;
						return (
							<li
								key={p.id}
								className="pp"
								style={style}
								aria-label={[base, ...extra].join(", ")}
							>
								<span aria-hidden="true" className="pp-avatar">
									<PlayerAvatar colors={colors} label={label} size="md" />
									{p.shirt !== null ? (
										<span className="pp-shirt num">{p.shirt}</span>
									) : null}
								</span>
								<span aria-hidden="true" className="pp-name">
									{name}
								</span>
								<MatchStatIcons
									goals={p.goals}
									assists={p.assists}
									yellowCards={p.yellowCards}
									redCards={p.redCards}
								/>
							</li>
						);
					})}
				</ol>
			</div>

			<section aria-labelledby="lineup-subs" className="lineup-subs">
				<h3 id="lineup-subs" className="lineup-subs-title">
					{t("lineup.subsTitle")}
				</h3>
				{subs.length ? (
					<ul className="lineup-sublist">
						{subs.map((p) => {
							const label = positionLabel(p.positionCode, p.group, lang);
							const extra = statsText(t, p);
							return (
								<li key={p.id} className="lineup-sub">
									<PlayerAvatar colors={colors} label={label} size="sm" />
									<span className="lineup-sub-name">
										<span className="num">{p.shirt ?? "—"}</span>{" "}
										{displayName(p.name, p.shortName)}
									</span>
									{p.subbedInMinute !== null ? (
										<span className="lineup-sub-min num">
											{t("lineup.subMinute", { n: p.subbedInMinute })}
										</span>
									) : null}
									<MatchStatIcons
										goals={p.goals}
										assists={p.assists}
										yellowCards={p.yellowCards}
										redCards={p.redCards}
									/>
									<span className="sr-only">
										{[`${groupName(p.group)} (${label})`, ...extra].join(", ")}
									</span>
								</li>
							);
						})}
					</ul>
				) : (
					<p className="lineup-subs-none">{t("lineup.subsNone")}</p>
				)}
			</section>
		</div>
	);
}
