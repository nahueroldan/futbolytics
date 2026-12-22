"use client";

import {
	ArrowDownAZ,
	ChevronLeft,
	ChevronRight,
	Columns2,
	Trophy,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
	type FocusEvent,
	type KeyboardEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	type CarouselGeometry,
	cardDistance,
	cardTransform,
	DESKTOP_PARAMS,
	focusX,
	MOBILE_PARAMS,
	nearestIndex,
	scrollForIndex,
	snapMargin,
} from "@/lib/ui/team-carousel";
import { IconButton } from "./icon-button";
import { TeamCard, type TeamTile } from "./team-card";

export type { TeamTile } from "./team-card";

type Sort = "az" | "annual" | "zone";
const SORTS = [
	{ key: "az", icon: ArrowDownAZ, label: "sortAz" },
	{ key: "annual", icon: Trophy, label: "sortAnnual" },
	{ key: "zone", icon: Columns2, label: "sortZone" },
] as const;

const big = Number.POSITIVE_INFINITY;

function sortTiles(tiles: TeamTile[], sort: Sort, locale: string): TeamTile[] {
	const byName = (a: TeamTile, b: TeamTile) =>
		a.team.name.localeCompare(b.team.name, locale);
	return [...tiles].sort((a, b) => {
		if (sort === "annual") {
			return (
				(a.annual?.position ?? big) - (b.annual?.position ?? big) ||
				byName(a, b)
			);
		}
		if (sort === "zone") {
			return (
				(a.zone?.group ?? "~").localeCompare(b.zone?.group ?? "~") ||
				(a.zone?.position ?? big) - (b.zone?.position ?? big) ||
				byName(a, b)
			);
		}
		return byName(a, b);
	});
}

/** true si el usuario pidio menos movimiento: sin giro 3D del carrusel, scroll plano. */
function useReducedMotion(): boolean {
	const [reduced, setReduced] = useState(false);
	useEffect(() => {
		const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
		setReduced(mq.matches);
		const on = (e: MediaQueryListEvent) => setReduced(e.matches);
		mq.addEventListener("change", on);
		return () => mq.removeEventListener("change", on);
	}, []);
	return reduced;
}

/** true desde 1024px: cartas mas grandes y laterales con menos giro. */
function useDesktop(): boolean {
	const [desktop, setDesktop] = useState(false);
	useEffect(() => {
		const mq = window.matchMedia("(min-width: 1024px)");
		setDesktop(mq.matches);
		const on = (e: MediaQueryListEvent) => setDesktop(e.matches);
		mq.addEventListener("change", on);
		return () => mq.removeEventListener("change", on);
	}, []);
	return desktop;
}

/** Cartas con `priority` (escudo eager): las ~5 visibles al cargar. */
const PRIORITY_CARDS = 5;

/**
 * Cartas de equipos en un carrusel horizontal con scroll-snap: la carta del
 * centro queda de frente y las laterales giran en Y (rotateY + escala +
 * opacidad, sin deformar), calculado en cada frame de scroll con
 * requestAnimationFrame y escrito directo en el DOM (solo transform/opacity).
 * Orden por defecto alfabetico; tambien por tabla anual o por zona. Flechas
 * (botones y teclado) y swipe nativo. Con prefers-reduced-motion no hay giro 3D.
 */
export function TeamsGrid({
	tiles,
	locale,
	season,
	kind = "league",
	unit = "group",
}: {
	tiles: TeamTile[];
	locale: string;
	season: string;
	/** `cup`: sin tabla anual; el orden "por zona" es "por grupo" y las cifras son de la fase de grupos. */
	kind?: "league" | "cup";
	/** Solo `cup`: como se llama la subdivision ("group" = grupos, "zone" = zonas de una division). */
	unit?: "group" | "zone";
}) {
	const t = useTranslations("Teams");
	const hasZones = tiles.some((x) => x.zone !== null);
	const sorts = SORTS.filter(
		(s) =>
			kind === "league" ||
			(s.key !== "annual" && (s.key !== "zone" || hasZones)),
	);
	const [sort, setSort] = useState<Sort>("az");
	const [active, setActive] = useState(0);
	const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
	const [announce, setAnnounce] = useState("");
	// El anuncio de aria-live solo arranca con la interaccion del usuario (no al cargar).
	const touched = useRef(false);
	const reduced = useReducedMotion();
	const desktop = useDesktop();
	const params = desktop ? DESKTOP_PARAMS : MOBILE_PARAMS;
	const scroller = useRef<HTMLUListElement>(null);
	const frame = useRef(0);
	// Destino de un desplazamiento por flecha en curso: varias pulsaciones seguidas se acumulan.
	const target = useRef<number | null>(null);
	// Geometria vigente (ver CarouselGeometry) y huella de la ultima aplicada a los margenes de snap.
	const geometry = useRef<CarouselGeometry | null>(null);
	const geometryKey = useRef("");
	const sorted = useMemo(
		() => sortTiles(tiles, sort, locale),
		[tiles, sort, locale],
	);

	const update = useCallback(() => {
		frame.current = 0;
		const el = scroller.current;
		if (!el) return;
		const items = Array.from(el.children) as HTMLElement[];
		if (items.length === 0) return;
		const pitch =
			items.length > 1
				? items[1].offsetLeft - items[0].offsetLeft
				: items[0].offsetWidth;
		const g: CarouselGeometry = {
			count: items.length,
			viewport: el.clientWidth,
			inset: items[0].offsetLeft,
			itemWidth: items[0].offsetWidth,
			pitch,
		};
		geometry.current = g;
		// Los puntos de snap siguen al foco: se reescriben solo si cambia la geometria.
		const key = `${g.count}|${g.pitch}|${g.inset}|${g.itemWidth}|${g.viewport}`;
		if (key !== geometryKey.current) {
			geometryKey.current = key;
			items.forEach((it, i) => {
				it.style.scrollMarginRight = `${snapMargin(i, g)}px`;
			});
		}
		const focus = el.scrollLeft + focusX(el.scrollLeft, g);
		const distances = items.map((it) =>
			cardDistance(it.offsetLeft + it.offsetWidth / 2, focus, pitch),
		);
		items.forEach((it, i) => {
			// El giro va en la carta (hija), no en el <li>: el area de snap usa la caja
			// transformada del <li>, y con perspectiva su centro se corria ~13px del
			// punto que calcula snapMargin (el navegador "reajustaba" al dar vuelta una carta).
			const card = it.firstElementChild as HTMLElement | null;
			if (reduced) {
				if (card) card.style.transform = "";
				it.style.opacity = "";
			} else {
				const c = cardTransform(distances[i], params);
				if (card) card.style.transform = c.transform;
				it.style.opacity = String(c.opacity);
			}
		});
		const nearest = nearestIndex(distances);
		if (target.current === nearest) target.current = null;
		setActive(nearest);
	}, [reduced, params]);

	const schedule = useCallback(() => {
		if (!frame.current) frame.current = requestAnimationFrame(update);
	}, [update]);

	// Al cambiar el orden o la preferencia de movimiento: vuelve a la primera y recalcula.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `sorted` dispara el recalculo cuando cambia el orden
	useLayoutEffect(() => {
		scroller.current?.scrollTo({ left: 0 });
		update();
	}, [sorted, update]);

	useEffect(() => {
		window.addEventListener("resize", schedule);
		return () => {
			window.removeEventListener("resize", schedule);
			if (frame.current) cancelAnimationFrame(frame.current);
			frame.current = 0;
		};
	}, [schedule]);

	const goTo = useCallback(
		(index: number) => {
			const el = scroller.current;
			const item = el?.children[index] as HTMLElement | undefined;
			const g = geometry.current;
			if (!el || !item || !g) return;
			target.current = index;
			el.scrollTo({
				left: scrollForIndex(index, g),
				behavior: reduced ? "auto" : "smooth",
			});
		},
		[reduced],
	);
	const last = sorted.length - 1;
	const step = (dir: 1 | -1) =>
		goTo(Math.min(last, Math.max(0, (target.current ?? active) + dir)));

	/** Indice de la carta que contiene el foco (o la activa si el foco esta fuera). */
	const focusedIndex = () => {
		const el = scroller.current;
		const idx = el
			? Array.from(el.children).findIndex((c) =>
					c.contains(document.activeElement),
				)
			: -1;
		return idx >= 0 ? idx : active;
	};
	/** Centra la carta y le pasa el foco (boton de la cara visible). */
	const focusCard = (index: number) => {
		const i = Math.min(last, Math.max(0, index));
		const item = scroller.current?.children[i] as HTMLElement | undefined;
		item
			?.querySelector<HTMLElement>(".tc-face:not([inert]) .tc-flip")
			?.focus({ preventScroll: true });
		goTo(i);
	};

	const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
		if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		touched.current = true;
		const from = target.current ?? focusedIndex();
		if (e.key === "ArrowLeft") {
			e.preventDefault();
			focusCard(from - 1);
		} else if (e.key === "ArrowRight") {
			e.preventDefault();
			focusCard(from + 1);
		} else if (e.key === "Home") {
			e.preventDefault();
			focusCard(0);
		} else if (e.key === "End") {
			e.preventDefault();
			focusCard(last);
		}
	};

	// Una carta que recibe el foco con Tab se centra (si no, el carrusel quedaria desfasado).
	const onFocus = (e: FocusEvent<HTMLUListElement>) => {
		const el = scroller.current;
		if (!el) return;
		const index = Array.from(el.children).findIndex((c) =>
			c.contains(e.target),
		);
		touched.current = true;
		if (index >= 0 && index !== active) goTo(index);
	};

	const onFlipChange = useCallback((slug: string, value: boolean) => {
		touched.current = true;
		setFlipped((prev) => {
			const next = new Set(prev);
			if (value) next.add(slug);
			else next.delete(slug);
			return next;
		});
	}, []);

	// Anuncio ("Carta 3 de 30: Boca Juniors, de frente") con un pequeno retraso: durante
	// un desplazamiento la carta activa cambia varias veces y solo importa la final.
	const current = sorted[active];
	const currentSide = current && flipped.has(current.team.slug);
	useEffect(() => {
		if (!touched.current || !current) return;
		const id = setTimeout(
			() =>
				setAnnounce(
					t("announce", {
						n: active + 1,
						total: sorted.length,
						team: current.team.name,
						side: t(currentSide ? "sideBack" : "sideFront"),
					}),
				),
			250,
		);
		return () => clearTimeout(id);
	}, [active, current, currentSide, sorted.length, t]);

	return (
		<section
			className="tcar-section space-y-2"
			aria-roledescription={t("carouselRole")}
			aria-label={t("carouselLabel")}
		>
			<div className="tcar-controls flex items-center justify-between gap-2 lg:justify-center lg:gap-8">
				<fieldset className="flex gap-2" aria-label={t("sortLabel")}>
					{sorts.map((s) => (
						<IconButton
							key={s.key}
							icon={s.icon}
							label={t(
								kind === "cup" && unit === "group" && s.key === "zone"
									? "sortGroup"
									: s.label,
							)}
							side="bottom"
							pressed={sort === s.key}
							onClick={() => setSort(s.key)}
						/>
					))}
				</fieldset>
				<div className="flex gap-2">
					<IconButton
						icon={ChevronLeft}
						label={t("prev")}
						side="bottom"
						disabled={active <= 0}
						onClick={() => step(-1)}
					/>
					<IconButton
						icon={ChevronRight}
						label={t("next")}
						side="bottom"
						disabled={active >= last}
						onClick={() => step(1)}
					/>
				</div>
			</div>
			<ul
				ref={scroller}
				className="tcar"
				onScroll={schedule}
				onPointerDown={() => {
					target.current = null;
				}}
				onWheel={() => {
					target.current = null;
				}}
				onKeyDown={onKeyDown}
				onFocus={onFocus}
			>
				{sorted.map((tile, i) => (
					// biome-ignore lint/a11y/useKeyWithClickEvents: comodidad para mouse y tactil; con teclado se navega con flechas y Tab
					<li
						key={tile.team.id}
						className="tcar-item"
						onClick={(e) => {
							// Tocar una carta lateral solo la centra; girarla es cosa de la carta activa.
							if (
								i !== active &&
								!(e.target as HTMLElement).closest("a,button")
							)
								goTo(i);
						}}
						aria-label={t("cardLabel", {
							n: i + 1,
							total: sorted.length,
							team: tile.team.name,
						})}
					>
						<TeamCard
							tile={tile}
							season={season}
							onFlipChange={onFlipChange}
							priority={i < PRIORITY_CARDS}
							active={i === active}
							kind={kind}
							unit={unit}
						/>
					</li>
				))}
			</ul>
			<p className="sr-only" aria-live="polite" aria-atomic="true">
				{announce}
			</p>
		</section>
	);
}
