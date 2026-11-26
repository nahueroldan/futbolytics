"use client";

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
	type CountryCode,
	DEFAULT_SELECTION,
	defaultSelectionFor,
	getCompetition,
	getDefaultCompetition,
	parseSelection,
	readCompetitionCookie,
	type Selection,
	serializeCompetitionCookie,
	serializeSelection,
} from "@/lib/competitions";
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
 * Expone el pais y la competencia elegidos. El HTML estatico (ISR) y la primera
 * hidratacion usan la competencia por defecto; despues de montar se lee la
 * cookie `fb_comp` (o localStorage como respaldo) y solo se cambia el estado si
 * la seleccion difiere.
 */
export function CompetitionProvider({ children }: { children: ReactNode }) {
	const [selection, setSelection] = useState<Selection>(DEFAULT_SELECTION);

	useEffect(() => {
		const saved = readSelection();
		if (saved) {
			setSelection((cur) =>
				cur.country === saved.country && cur.competition === saved.competition
					? cur
					: saved,
			);
		}
	}, []);

	const update = useCallback((next: Selection) => {
		setSelection(next);
		persist(next);
	}, []);

	const setCountry = useCallback(
		(country: CountryCode) => {
			if (getDefaultCompetition(country)) update(defaultSelectionFor(country));
		},
		[update],
	);

	const setCompetition = useCallback(
		(slug: string) => {
			if (getCompetition(selection.country, slug)) {
				update({ country: selection.country, competition: slug });
			}
		},
		[selection.country, update],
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
