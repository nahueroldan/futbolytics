import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import type { LineupPlayer, TeamLineup, TeamRef } from "@/lib/data";
import { formatShortDay } from "@/lib/format";
import { getCrestSrc, getTeamColors } from "@/lib/teams";
import {
	cardScale,
	layoutFormation,
	perspectiveWidth,
	perspectiveX,
	playerInitials,
	positionLabel,
} from "@/lib/ui/lineup-layout";
import { barPaint, patternPaint } from "@/lib/ui/pattern-paint";
import { displayName, type SquadGroupKey } from "@/lib/ui/squad";
import { EmptyState } from "./empty-state";
import { MatchStatIcons } from "./match-stat-icons";
import { PlayerAvatar } from "./player-avatar";
import { TeamBadge } from "./team-badge";

/**
 * Ultima formacion: una cancha en perspectiva (trapecio: angosta arriba, en el
 * arco rival, y ancha abajo, como la vista de transmision) con los 11 titulares
 * como cartas de escudo (dorado con el borde en los colores del club), el
 * encabezado con rival, resultado, fecha y formacion, y los suplentes que
 * entraron. Cada carta: dorsal y posicion arriba a la izquierda, avatar con las
 * iniciales (sin fotos), apellido, goles, asistencias y minutos del partido y el
 * escudo del club. Las cartas de las filas lejanas son un poco mas chicas.
 * Server Component, sin JS en el cliente.
 */

const STRIPES = 10;
const VB_H = 150;

/** Punto de la cancha plana (u: ancho 0..100, v: fondo 0..100) en el viewBox con perspectiva. */
function project(u: number, v: number): string {
	const x = 50 + (u - 50) * perspectiveWidth(v);
	return `${Math.round(x * 100) / 100},${Math.round(v * (VB_H / 100) * 100) / 100}`;
}

function polyline(points: [number, number][]): string {
	return points.map(([u, v]) => project(u, v)).join(" ");
}

/** Arco elíptico de la cancha plana (centro, radios y angulos en grados desde "arriba"). */
function arc(
	cu: number,
	cv: number,
	ru: number,
	rv: number,
	from: number,
	to: number,
	n = 14,
): [number, number][] {
	return Array.from({ length: n + 1 }, (_, i) => {
		const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
		return [cu + ru * Math.sin(a), cv - rv * Math.cos(a)] as [number, number];
	});
}

/** Franjas de cesped: las cercanas son mas altas, como en perspectiva. */
function stripeBounds(): number[] {
	return Array.from(
		{ length: STRIPES + 1 },
		(_, i) => 100 * (i / STRIPES) ** 1.35,
	);
}

function Pitch() {
	const bounds = stripeBounds();
	const edge = (v: number, side: -1 | 1) =>
		50 + side * 50 * perspectiveWidth(v);
	const circle = arc(50, 50, 15, 8, 0, 360, 48);
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			viewBox={`0 0 100 ${VB_H}`}
			preserveAspectRatio="none"
			className="pitch-svg"
		>
			{bounds.slice(0, -1).map((v0, i) => {
				const v1 = bounds[i + 1];
				const y0 = (v0 * VB_H) / 100;
				const y1 = (v1 * VB_H) / 100;
				const pts = `${edge(v0, -1)},${y0} ${edge(v0, 1)},${y0} ${edge(v1, 1)},${y1} ${edge(v1, -1)},${y1}`;
				return (
					<polygon
						// biome-ignore lint/suspicious/noArrayIndexKey: franjas fijas y decorativas
						key={i}
						points={pts}
						className={i % 2 === 0 ? "pitch-band-a" : "pitch-band-b"}
					/>
				);
			})}
			<g className="pitch-line">
				<polygon
					points={polyline([
						[3, 2],
						[97, 2],
						[97, 98],
						[3, 98],
					])}
				/>
				<polyline
					points={polyline([
						[3, 50],
						[97, 50],
					])}
				/>
				<polygon points={polyline(circle)} />
				<circle
					cx={project(50, 50).split(",")[0]}
					cy={project(50, 50).split(",")[1]}
					r="0.8"
					className="pitch-dot"
				/>
				{/* Area propia (abajo): area grande, chica, punto y semicirculo. */}
				<polygon
					points={polyline([
						[22, 98],
						[22, 80],
						[78, 80],
						[78, 98],
					])}
				/>
				<polygon
					points={polyline([
						[38, 98],
						[38, 91],
						[62, 91],
						[62, 98],
					])}
				/>
				<polyline points={polyline(arc(50, 87, 14, 9.5, -42, 42))} />
				<circle
					cx={project(50, 87).split(",")[0]}
					cy={project(50, 87).split(",")[1]}
					r="0.8"
					className="pitch-dot"
				/>
				{/* Area rival (arriba). */}
				<polygon
					points={polyline([
						[22, 2],
						[22, 20],
						[78, 20],
						[78, 2],
					])}
				/>
				<polygon
					points={polyline([
						[38, 2],
						[38, 9],
						[62, 9],
						[62, 2],
					])}
				/>
				<polyline points={polyline(arc(50, 13, 14, 9.5, 138, 222))} />
				<circle
					cx={project(50, 13).split(",")[0]}
					cy={project(50, 13).split(",")[1]}
					r="0.8"
					className="pitch-dot"
				/>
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
	const crest = getCrestSrc(team.slug);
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
						const extra = [
							...statsText(t, p),
							...(p.minutes !== null
								? [t("lineup.minutes", { n: p.minutes })]
								: []),
						];
						const style = {
							"--x": perspectiveX(spot.x, spot.y),
							"--y": spot.y,
							"--s": cardScale(spot.y),
						} as CSSProperties;
						const stats = [
							{ key: "g", value: p.goals, label: t("lineup.statGoals") },
							{ key: "a", value: p.assists, label: t("lineup.statAssists") },
							{
								key: "m",
								value: p.minutes ?? "—",
								label: t("lineup.statMinutes"),
							},
						];
						return (
							<li
								key={p.id}
								className="pp"
								style={style}
								aria-label={[base, ...extra].join(", ")}
							>
								<span aria-hidden="true" className="pc">
									<span className="pc-face">
										<span className="pc-top">
											<span className="pc-id">
												<span className="pc-num num">{p.shirt ?? "—"}</span>
												<span className="pc-pos">{label}</span>
											</span>
											<PlayerAvatar
												colors={colors}
												label={playerInitials(p.name)}
												size="sm"
											/>
										</span>
										<span className="pc-name">{name}</span>
										<span className="pc-stats">
											{stats.map((st) => (
												<span key={st.key} className="pc-stat">
													<span className="pc-stat-v num">{st.value}</span>
													<span className="pc-stat-l">{st.label}</span>
												</span>
											))}
										</span>
										{crest ? (
											// biome-ignore lint/performance/noImgElement: webp ya optimizado y servido desde /public
											<img
												src={crest}
												alt=""
												width={16}
												height={16}
												loading="lazy"
												decoding="async"
												className="pc-crest"
											/>
										) : null}
									</span>
								</span>
								<MatchStatIcons
									goals={0}
									assists={0}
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
