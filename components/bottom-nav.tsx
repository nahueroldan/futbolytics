"use client";

import {
	CalendarDays,
	Ellipsis,
	House,
	type LucideIcon,
	Network,
	Percent,
	Settings2,
	Shield,
	Table2,
	X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { competitionKey } from "@/lib/competitions";
import { Link, usePathname } from "@/lib/i18n";
import {
	BAR_ITEMS,
	isActivePath,
	MORE_ITEMS,
	type NavKey,
	navHref,
	visibleNavItems,
} from "@/lib/ui/nav-items";
import {
	nextFabVisible,
	nextFocusIndex,
	OPEN_SETTINGS_EVENT,
} from "@/lib/ui/settings-menu";
import { cn } from "@/lib/utils";
import { useCompetition } from "./competition-provider";
import { IconButton } from "./icon-button";

const ICONS: Record<NavKey, LucideIcon> = {
	home: House,
	tables: Table2,
	fixture: CalendarDays,
	bracket: Network,
	teams: Shield,
	averages: Percent,
};

const FOCUSABLE =
	'a[href],button:not([disabled]):not([tabindex="-1"]),[tabindex]:not([tabindex="-1"])';

/**
 * Navegacion movil (<1024px): pildora flotante abajo, como la de una app
 * nativa. Cinco destinos fijos con icono y etiqueta corta, y "Mas", que abre
 * un panel inferior con Promedios y Ajustes. Se oculta al bajar
 * el scroll y reaparece al subir (misma logica que el boton flotante). Desde
 * 1024px es `display: none` (no queda en el arbol de accesibilidad).
 */
export function BottomNav() {
	const t = useTranslations("Nav");
	const pathname = usePathname();
	const sheetId = useId();
	const titleId = useId();
	const moreRef = useRef<HTMLButtonElement>(null);
	const sheetRef = useRef<HTMLDivElement>(null);
	const [visible, setVisible] = useState(true);
	const [moreOpen, setMoreOpen] = useState(false);
	const moreOpenRef = useRef(moreOpen);
	moreOpenRef.current = moreOpen;

	// En rutas de competencia es la de la URL; fuera de ellas, la elegida/guardada.
	const { competition } = useCompetition();
	const compKey = competition ? competitionKey(competition) : "";
	const barItems = visibleNavItems(BAR_ITEMS, competition);
	const moreItems = visibleNavItems(MORE_ITEMS, competition);

	const moreActive = moreItems.some((i) => isActivePath(pathname, i.href));

	// biome-ignore lint/correctness/useExhaustiveDependencies: cerrar el panel al navegar
	useEffect(() => {
		setMoreOpen(false);
	}, [pathname]);

	// Visibilidad por direccion de scroll (pasivo, una lectura por frame).
	useEffect(() => {
		let prevY = window.scrollY;
		let frame = 0;
		let current = true;
		const tick = () => {
			frame = 0;
			const y = window.scrollY;
			const next = nextFabVisible({
				prevY,
				y,
				visible: current,
				pinned: moreOpenRef.current,
			});
			prevY = y;
			if (next !== current) {
				current = next;
				setVisible(next);
			}
		};
		const onScroll = () => {
			if (!frame) frame = requestAnimationFrame(tick);
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", onScroll);
			if (frame) cancelAnimationFrame(frame);
		};
	}, []);

	// Foco inicial al abrir el panel.
	useEffect(() => {
		if (!moreOpen) return;
		sheetRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
	}, [moreOpen]);

	const closeMore = () => {
		setMoreOpen(false);
		moreRef.current?.focus();
	};

	const onSheetKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
		if (e.key === "Escape") {
			e.stopPropagation();
			closeMore();
			return;
		}
		if (e.key !== "Tab") return;
		const items = Array.from(
			sheetRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
		);
		const idx = nextFocusIndex(
			items.length,
			items.indexOf(document.activeElement as HTMLElement),
			e.shiftKey,
		);
		if (idx < 0) return;
		e.preventDefault();
		items[idx].focus();
	};

	const openSettings = () => {
		// El foco queda en "Mas": Ajustes lo recuerda y lo devuelve al cerrar.
		moreRef.current?.focus();
		setMoreOpen(false);
		window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
	};

	return (
		<div className="lg:hidden">
			<nav
				aria-label={t("label")}
				className="bnav"
				data-visible={visible || moreOpen}
				onFocus={() => setVisible(true)}
			>
				<ul className="bnav-list">
					{barItems.map((item) => {
						const Icon = ICONS[item.key];
						const active = isActivePath(pathname, item.href);
						return (
							<li key={item.href}>
								<Link
									href={navHref(item, compKey)}
									aria-current={active ? "page" : undefined}
									className="bnav-item"
								>
									<Icon aria-hidden="true" className="size-6" />
									<span>{t(item.key)}</span>
								</Link>
							</li>
						);
					})}
					<li>
						<button
							ref={moreRef}
							type="button"
							className={cn("bnav-item", moreActive && "bnav-item-on")}
							aria-haspopup="dialog"
							aria-expanded={moreOpen}
							aria-controls={moreOpen ? sheetId : undefined}
							onClick={() => setMoreOpen((v) => !v)}
						>
							<Ellipsis aria-hidden="true" className="size-6" />
							<span>{t("more")}</span>
						</button>
					</li>
				</ul>
			</nav>
			{moreOpen ? (
				<>
					<div
						className="settings-scrim"
						onClick={closeMore}
						aria-hidden="true"
					/>
					<div
						ref={sheetRef}
						id={sheetId}
						role="dialog"
						aria-modal="true"
						aria-labelledby={titleId}
						className="settings-panel"
						onKeyDown={onSheetKeyDown}
					>
						<div className="mb-3 flex shrink-0 items-center justify-between gap-3">
							<h2 id={titleId} className="display t-h3">
								{t("moreTitle")}
							</h2>
							<IconButton
								icon={X}
								label={t("moreClose")}
								side="bottom"
								onClick={closeMore}
							/>
						</div>
						<ul className="settings-body space-y-2">
							{moreItems.map((item) => {
								const Icon = ICONS[item.key];
								return (
									<li key={item.href}>
										<Link
											href={navHref(item, compKey)}
											aria-current={
												isActivePath(pathname, item.href) ? "page" : undefined
											}
											className="settings-opt no-underline"
										>
											<Icon aria-hidden="true" className="size-5 shrink-0" />
											<span className="min-w-0 flex-1">{t(item.key)}</span>
										</Link>
									</li>
								);
							})}
							<li>
								<button
									type="button"
									className="settings-opt"
									onClick={openSettings}
								>
									<Settings2 aria-hidden="true" className="size-5 shrink-0" />
									<span className="min-w-0 flex-1">{t("settings")}</span>
								</button>
							</li>
						</ul>
					</div>
				</>
			) : null}
		</div>
	);
}
