"use client";

import { Check, Monitor, Moon, Settings2, StarOff, Sun, X } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import {
	Fragment,
	type KeyboardEvent,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import {
	type CountryCode,
	getCompetitions,
	getLiveCountries,
	stripCompetitionPrefix,
} from "@/lib/competitions";
import { usePathname, useRouter } from "@/lib/i18n";
import { browserStorage } from "@/lib/storage";
import {
	applyTheme,
	applyThemeAnimated,
	readTheme,
	THEMES,
	type ThemeChoice,
	writeTheme,
} from "@/lib/theme";
import {
	applyHomeLayout,
	DEFAULT_HOME_LAYOUT,
	type HomeLayout,
	readHomeLayout,
	writeHomeLayout,
} from "@/lib/ui/home-layout";
import {
	groupCompetitions,
	HOME_SECTION_MIN_WIDTH,
	hasMoreSoon,
	nextFabVisible,
	nextFocusIndex,
	nextRadioIndex,
	OPEN_SETTINGS_EVENT,
	visibleSections,
	visualOrder,
} from "@/lib/ui/settings-menu";
import { useFavorite } from "@/lib/use-favorite";
import { useStored } from "@/lib/use-stored";
import { useCompetition } from "./competition-provider";
import { CountryFlag } from "./country-flag";
import { HomeLayoutPicker } from "./home-layout-picker";
import { IconButton } from "./icon-button";
import { useTeamColors } from "./team-theme-sync";

const THEME_ICON = { system: Monitor, light: Sun, dark: Moon } as const;
const LANG_NAME = { es: "Español", en: "English" } as const;
const LOCALE_ORDER = ["es", "en"] as const;
const FOCUSABLE =
	'a[href],button:not([disabled]):not([tabindex="-1"]),[tabindex]:not([tabindex="-1"])';

const WIDE_QUERY = `(min-width: ${HOME_SECTION_MIN_WIDTH}px)`;

/** true desde 640px de ancho (en el servidor y en la hidratacion, false). */
function useWide(): boolean {
	return useSyncExternalStore(
		(cb) => {
			const mq = window.matchMedia(WIDE_QUERY);
			mq.addEventListener("change", cb);
			return () => mq.removeEventListener("change", cb);
		},
		() => window.matchMedia(WIDE_QUERY).matches,
		() => false,
	);
}

/** Flechas, Home y End en un radiogroup: selecciona y mueve el foco (tabindex itinerante). */
function arrowSelect<T extends string>(
	e: KeyboardEvent<HTMLDivElement>,
	values: readonly T[],
	current: T,
	choose: (v: T) => void,
) {
	const idx = nextRadioIndex(values.length, values.indexOf(current), e.key);
	if (idx < 0) return;
	e.preventDefault();
	choose(values[idx]);
	e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[idx]?.focus();
}

/**
 * Ajustes. Desde 1024px: boton flotante (FAB) que abre un popover. Por debajo
 * de 1024px el FAB no se muestra (`display: none`): el panel, siempre como
 * bottom sheet, lo abre la barra inferior (item "Mas" > Ajustes) con el evento
 * `OPEN_SETTINGS_EVENT`. Pais y competencia (siempre, lo primero que se ve),
 * Inicio (solo en el inicio y desde 640px: en el celular la grilla es siempre
 * 1 columna), Idioma y Tema. El FAB se
 * oculta al bajar el scroll y reaparece al subir (listener pasivo con rAF).
 */
export function SettingsMenu() {
	const t = useTranslations("Settings");
	const tTheme = useTranslations("Theme");
	const locale = useLocale() as keyof typeof LANG_NAME;
	const router = useRouter();
	const pathname = usePathname();
	const panelId = useId();
	const titleId = useId();
	const fabRef = useRef<HTMLButtonElement>(null);
	// Quien abrio el panel (el FAB o "Mas" de la barra): ahi vuelve el foco al cerrar.
	const returnRef = useRef<HTMLElement | null>(null);
	const wide = useWide();
	const panelRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [visible, setVisible] = useState(true);
	const [announcement, setAnnouncement] = useState("");
	const openRef = useRef(open);
	openRef.current = open;

	const [theme, setTheme] = useStored<ThemeChoice>(
		readTheme,
		writeTheme,
		"system",
	);
	// Distribucion del inicio: el script del <head> ya dejo los data-home-* en
	// <html> antes de pintar; aqui se escribe en localStorage y se aplica al instante.
	const [homeLayout, setHomeLayout] = useStored<HomeLayout>(
		readHomeLayout,
		writeHomeLayout,
		DEFAULT_HOME_LAYOUT,
	);
	const chooseHomeLayout = (next: HomeLayout) => {
		setHomeLayout(next);
		applyHomeLayout(next);
	};
	const { selection, setCountry, setCompetition } = useCompetition();
	const competitions = getCompetitions(selection.country);
	const [favorite, setFavorite] = useFavorite();
	const [teamColors, setTeamColors] = useTeamColors();
	const sections = visibleSections({
		home: stripCompetitionPrefix(pathname) === "/" && wide,
		team: favorite !== null,
	});
	const countries = getLiveCountries();
	const groups = groupCompetitions(competitions);
	const moreSoon = hasMoreSoon(countries.length, competitions.length);
	const chooseCountry = (code: CountryCode) => {
		if (code === selection.country) return;
		setCountry(code);
		setAnnouncement(
			t("countryChanged", {
				country: countries.find((c) => c.code === code)?.name[locale] ?? code,
			}),
		);
	};
	const chooseCompetition = (slug: string) => {
		if (slug === selection.competition) return;
		setCompetition(slug);
		setAnnouncement(
			t("competitionChanged", {
				competition:
					competitions.find((c) => c.slug === slug)?.name[locale] ?? slug,
			}),
		);
	};

	const close = useCallback(() => {
		setOpen(false);
		setAnnouncement(t("closed"));
		(returnRef.current ?? fabRef.current)?.focus();
	}, [t]);

	// La barra inferior movil abre Ajustes por evento (el FAB no existe ahi).
	useEffect(() => {
		const onOpen = () => {
			returnRef.current = document.activeElement as HTMLElement | null;
			setOpen(true);
			setAnnouncement(t("opened"));
		};
		window.addEventListener(OPEN_SETTINGS_EVENT, onOpen);
		return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen);
	}, [t]);

	// En el 404 el servidor entrega un shell (`__next_error__`) sin el script de
	// tema del <head>: se reaplica el tema guardado al montar (en el resto de las
	// paginas es un no-op, ya lo dejo ese script).
	useEffect(() => {
		applyTheme(readTheme(browserStorage()));
	}, []);

	// Visibilidad por direccion de scroll: pasivo, una lectura de scrollY por frame.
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
				pinned: openRef.current,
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

	// Foco inicial al abrir el dialogo.
	useEffect(() => {
		if (!open) return;
		// Pais y competencia es lo primero: el foco entra por la opcion elegida del bloque.
		const panel = panelRef.current;
		(
			panel?.querySelector<HTMLElement>(
				'.settings-place [role="radio"][tabindex="0"]',
			) ?? panel?.querySelector<HTMLElement>(FOCUSABLE)
		)?.focus();
	}, [open]);

	const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
		if (e.key === "Escape") {
			e.stopPropagation();
			close();
			return;
		}
		if (e.key !== "Tab") return;
		const items = Array.from(
			panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
		).filter((el) => el.getAttribute("aria-disabled") !== "true");
		const idx = nextFocusIndex(
			items.length,
			items.indexOf(document.activeElement as HTMLElement),
			e.shiftKey,
		);
		if (idx < 0) return;
		e.preventDefault();
		items[idx].focus();
	};

	const chooseTheme = (next: ThemeChoice) => {
		applyThemeAnimated(next);
		setTheme(next);
		setAnnouncement(t("themeChanged", { theme: tTheme(next) }));
	};

	const toggleTeamColors = () => {
		const next = !teamColors;
		setTeamColors(next);
		setAnnouncement(t(next ? "teamColorsOn" : "teamColorsOff"));
	};

	const removeFavorite = () => {
		setFavorite(null);
		setAnnouncement(t("favoriteRemoved"));
	};

	const chooseLocale = (next: string) => {
		if (next === locale) return;
		setAnnouncement(
			t("languageChanged", {
				language: LANG_NAME[next as keyof typeof LANG_NAME],
			}),
		);
		setOpen(false);
		router.replace(pathname, { locale: next });
		(returnRef.current ?? fabRef.current)?.focus();
	};

	return (
		<div>
			<button
				ref={fabRef}
				type="button"
				className="fab"
				data-visible={visible || open}
				aria-label={open ? t("close") : t("open")}
				aria-haspopup="dialog"
				aria-expanded={open}
				aria-controls={open ? panelId : undefined}
				onClick={() => {
					if (open) close();
					else {
						returnRef.current = fabRef.current;
						setOpen(true);
						setAnnouncement(t("opened"));
					}
				}}
				onFocus={() => setVisible(true)}
			>
				<Settings2 aria-hidden="true" className="size-6" />
			</button>
			<div role="status" aria-live="polite" className="sr-only">
				{announcement}
			</div>
			{open ? (
				<>
					<div className="settings-scrim" onClick={close} aria-hidden="true" />
					<div
						ref={panelRef}
						id={panelId}
						role="dialog"
						aria-modal="true"
						aria-labelledby={titleId}
						className="settings-panel"
						onKeyDown={onKeyDown}
					>
						<div className="mb-3 flex shrink-0 items-center justify-between gap-3">
							<h2 id={titleId} className="display t-h3">
								{t("title")}
							</h2>
							<IconButton
								icon={X}
								label={t("close")}
								side="bottom"
								onClick={close}
							/>
						</div>
						<div className="settings-body">
							{sections.map((id) => (
								<section
									key={id}
									aria-labelledby={`${panelId}-${id}`}
									className={id === "place" ? "settings-place" : undefined}
								>
									<h3
										id={`${panelId}-${id}`}
										className="settings-eyebrow eyebrow"
									>
										{t(id)}
									</h3>
									{id === "place" ? (
										<>
											{/* biome-ignore lint/a11y/useSemanticElements: radiogroup de botones (patron WAI-ARIA), sin <fieldset> */}
											<div
												role="radiogroup"
												aria-label={t("countryList")}
												className="settings-countries"
												onKeyDown={(e) =>
													arrowSelect(
														e,
														countries.map((c) => c.code),
														selection.country,
														chooseCountry,
													)
												}
											>
												{countries.map((c) => {
													const on = selection.country === c.code;
													return (
														<Fragment key={c.code}>
															{/* biome-ignore lint/a11y/useSemanticElements: radio de botones (patron WAI-ARIA), sin <input type="radio"> */}
															<button
																type="button"
																role="radio"
																aria-checked={on}
																aria-describedby={`${panelId}-count-${c.code}`}
																tabIndex={on ? 0 : -1}
																className="settings-chip"
																onClick={() => chooseCountry(c.code)}
															>
																<CountryFlag
																	code={c.code}
																	className="h-4 w-6 shrink-0 rounded-[2px]"
																/>
																<span className="min-w-0 truncate">
																	{c.name[locale]}
																</span>
																<span
																	aria-hidden="true"
																	className="settings-count num"
																>
																	· {getCompetitions(c.code).length}
																</span>
															</button>
															<span
																id={`${panelId}-count-${c.code}`}
																className="sr-only"
															>
																{t("competitionCount", {
																	count: getCompetitions(c.code).length,
																})}
															</span>
														</Fragment>
													);
												})}
											</div>
											{/* biome-ignore lint/a11y/useSemanticElements: radiogroup de botones (patron WAI-ARIA), sin <fieldset> */}
											<div
												role="radiogroup"
												aria-label={t("competitionList")}
												className="settings-comps"
												onKeyDown={(e) =>
													arrowSelect(
														e,
														visualOrder(competitions),
														selection.competition,
														chooseCompetition,
													)
												}
											>
												{groups.map((g) => (
													// biome-ignore lint/a11y/useSemanticElements: grupo dentro del radiogroup (patron WAI-ARIA), sin <fieldset>
													<div
														key={g.group ?? "other"}
														role="group"
														aria-labelledby={
															g.heading
																? `${panelId}-grp-${g.group}`
																: undefined
														}
														aria-label={
															g.heading ? undefined : t("competitionList")
														}
														className="settings-group"
													>
														{g.heading && g.group ? (
															<p
																id={`${panelId}-grp-${g.group}`}
																className="settings-group-title eyebrow"
															>
																{t(g.group)}
															</p>
														) : null}
														{g.items.map((c) => {
															const on = selection.competition === c.slug;
															return (
																// biome-ignore lint/a11y/useSemanticElements: radio de botones (patron WAI-ARIA), sin <input type="radio">
																<button
																	key={c.slug}
																	type="button"
																	role="radio"
																	aria-checked={on}
																	tabIndex={on ? 0 : -1}
																	className="settings-comp"
																	onClick={() => chooseCompetition(c.slug)}
																>
																	<span className="settings-emblem">
																		<Image
																			src={c.logo}
																			alt=""
																			width={c.logoWidth}
																			height={c.logoHeight}
																			unoptimized
																			className="h-6 w-auto"
																		/>
																	</span>
																	<span className="min-w-0 flex-1 truncate">
																		{c.name[locale]}
																	</span>
																	{c.group ? (
																		<span
																			aria-hidden="true"
																			className="settings-kind eyebrow"
																		>
																			{t(`${c.group}Tag`)}
																		</span>
																	) : null}
																	{on ? (
																		<Check
																			aria-hidden="true"
																			className="size-5 shrink-0"
																		/>
																	) : null}
																</button>
															);
														})}
													</div>
												))}
											</div>
											{moreSoon ? (
												<p className="settings-note">{t("moreSoon")}</p>
											) : null}
										</>
									) : null}
									{id === "home" ? (
										<HomeLayoutPicker
											layout={homeLayout}
											onChange={chooseHomeLayout}
											announce={setAnnouncement}
										/>
									) : null}
									{id === "language" ? (
										<div className="flex gap-2">
											{LOCALE_ORDER.map((l) => (
												<IconButton
													key={l}
													label={LANG_NAME[l]}
													pressed={locale === l}
													side="top"
													glyph={
														// El codigo sale de un ::before (no es texto del DOM): axe
														// (label-content-name-mismatch) no lo compara con el nombre.
														<span className="lang-glyph" data-code={l} />
													}
													onClick={() => chooseLocale(l)}
												/>
											))}
										</div>
									) : null}
									{id === "theme" ? (
										<div className="flex gap-2">
											{THEMES.map((th) => (
												<IconButton
													key={th}
													icon={THEME_ICON[th]}
													label={tTheme(th)}
													pressed={theme === th}
													side="top"
													onClick={() => chooseTheme(th)}
												/>
											))}
										</div>
									) : null}
									{id === "team" ? (
										<>
											{/* biome-ignore lint/a11y/useSemanticElements: interruptor de boton (patron WAI-ARIA switch), sin <input type="checkbox"> */}
											<button
												type="button"
												role="switch"
												aria-checked={teamColors}
												className="settings-comp"
												onClick={toggleTeamColors}
											>
												<span className="min-w-0 flex-1 truncate">
													{t("teamColors")}
												</span>
												<span className="settings-switch" aria-hidden="true" />
											</button>
											<p className="settings-note">{t("teamColorsNote")}</p>
											<button
												type="button"
												className="settings-comp mt-3"
												onClick={removeFavorite}
											>
												<StarOff
													aria-hidden="true"
													className="size-5 shrink-0"
												/>
												<span className="min-w-0 flex-1 truncate">
													{t("removeFavorite")}
												</span>
											</button>
										</>
									) : null}
								</section>
							))}
						</div>
					</div>
				</>
			) : null}
		</div>
	);
}
