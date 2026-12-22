"use client";

import { useParams } from "next/navigation";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import {
	COMPETITION_STORAGE_KEY,
	type Competition,
	type CompetitionSection,
	type CountryCode,
	competitionKey,
	compHomeHref,
	compHref,
	DEFAULT_COMPETITION_KEY,
	DEFAULT_SELECTION,
	defaultSelectionFor,
	getCompetition,
	getCompetitionByKey,
	getDefaultCompetition,
	parseSelection,
	readCompetitionCookie,
	type Selection,
	serializeCompetitionCookie,
	serializeSelection,
	stripCompetitionPrefix,
} from "@/lib/competitions";
import { usePathname, useRouter } from "@/lib/i18n";
import { browserStorage, readStored, writeStored } from "@/lib/storage";

type Ctx = {
	selection: Selection;
	setCountry: (country: CountryCode) => void;
	setCompetition: (slug: string) => void;
};

const CompetitionContext = createContext<Ctx>({
	selection: DEFAULT_SELECTION,
	setCountry: () => {},
	setCompetition: () => {},
});

function readSelection(): Selection | null {
	let fromCookie: Selection | null = null;
	try {
		fromCookie = readCompetitionCookie(document.cookie);
	} catch {}
	return (
		fromCookie ??
		parseSelection(readStored(browserStorage(), COMPETITION_STORAGE_KEY))
	);
}

function persist(sel: Selection) {
	try {
		// biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API no esta en Safari; es una preferencia simple
		document.cookie = serializeCompetitionCookie(sel, {
			secure: window.location.protocol === "https:",
		});
	} catch {}
	writeStored(
		browserStorage(),
		COMPETITION_STORAGE_KEY,
		serializeSelection(sel),
	);
}

/**
 * Expone el pais y la competencia elegidos.
 * - Dentro de una ruta de competencia (`/{scope}/{comp}/...`) la seleccion sale
 *   de la URL (`useParams`): el HTML estatico ya es el correcto, sin parpadeo, y
 *   la URL manda sobre la cookie. Esa competencia se guarda como "ultima
 *   visitada" (cookie `fb_comp` y localStorage).
 * - Fuera de ellas (inicio, equipos, 404) vale la cookie, luego localStorage y,
 *   si no hay nada, la competencia por defecto. El HTML estatico y la primera
 *   hidratacion usan la por defecto; despues de montar se lee lo guardado y solo
 *   se cambia el estado si difiere.
 * - `setCompetition` dentro de una ruta de competencia navega a LA MISMA seccion
 *   de la otra competencia (o a sus tablas si no la tiene); desde un inicio
 *   (`/` o `/{scope}/{comp}`), al inicio de la otra; fuera de ellas solo
 *   guarda la preferencia. El middleware no redirige por cookie.
 */
export function CompetitionProvider({ children }: { children: ReactNode }) {
	const params = useParams<{ scope?: string; comp?: string }>();
	const pathname = usePathname();
	const router = useRouter();
	// El inicio `/` es el de la competencia por defecto (la LPF): cuenta como su ruta.
	const routeCompetition = getCompetitionByKey(
		params?.scope && params?.comp
			? `${params.scope}/${params.comp}`
			: pathname === "/"
				? DEFAULT_COMPETITION_KEY
				: null,
	);
	const routeSlug = routeCompetition?.slug;
	const routeCountry = routeCompetition?.country;

	const [stored, setStored] = useState<Selection>(DEFAULT_SELECTION);

	useEffect(() => {
		const saved = readSelection();
		if (saved) {
			setStored((cur) =>
				cur.country === saved.country && cur.competition === saved.competition
					? cur
					: saved,
			);
		}
	}, []);

	// Ultima visitada: al entrar a una ruta de competencia se guarda esa.
	useEffect(() => {
		if (!routeSlug || !routeCountry) return;
		const next: Selection = { country: routeCountry, competition: routeSlug };
		setStored((cur) =>
			cur.country === next.country && cur.competition === next.competition
				? cur
				: next,
		);
		// Cookie y localStorage a la vez (solo corre al entrar a otra competencia).
		persist(next);
	}, [routeSlug, routeCountry]);

	const selection: Selection =
		routeSlug && routeCountry
			? { country: routeCountry, competition: routeSlug }
			: stored;

	const update = useCallback((next: Selection) => {
		setStored(next);
		persist(next);
	}, []);

	// Inicio -> inicio de la otra competencia; otra seccion -> la misma seccion
	// de la otra competencia (o tablas si no la tiene).
	const goTo = useCallback(
		(target: Competition) => {
			const rest = stripCompetitionPrefix(pathname);
			if (rest === "/") {
				router.push(compHomeHref(competitionKey(target)));
				return;
			}
			const section = rest.split("/")[1];
			const key = competitionKey(target);
			const sections = target.sections as readonly string[];
			if (sections.includes(section)) {
				router.push(compHref(key, section as CompetitionSection));
				return;
			}
			// Sin la seccion: tablas si la tiene (hoy el caso de la copa desde
			// promedios); si no (copas sin tablas), el inicio de la competencia.
			router.push(
				sections.includes("tablas")
					? compHref(key, "tablas")
					: compHomeHref(key),
			);
		},
		[pathname, router],
	);

	const setCountry = useCallback(
		(country: CountryCode) => {
			const next = getDefaultCompetition(country);
			if (!next) return;
			update(defaultSelectionFor(country));
			if (routeCompetition) goTo(next);
		},
		[update, routeCompetition, goTo],
	);

	const setCompetition = useCallback(
		(slug: string) => {
			const next = getCompetition(selection.country, slug);
			if (!next) return;
			update({ country: selection.country, competition: slug });
			if (routeCompetition) goTo(next);
		},
		[selection.country, update, routeCompetition, goTo],
	);

	const value = useMemo(
		() => ({ selection, setCountry, setCompetition }),
		[selection, setCountry, setCompetition],
	);
	return (
		<CompetitionContext.Provider value={value}>
			{children}
		</CompetitionContext.Provider>
	);
}

export function useCompetition() {
	const { selection, ...actions } = useContext(CompetitionContext);
	const competition =
		getCompetition(selection.country, selection.competition) ??
		getDefaultCompetition(selection.country);
	return { selection, competition, ...actions };
}
