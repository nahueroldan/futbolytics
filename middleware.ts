import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import {
	COMPETITION_COOKIE,
	COMPETITION_COOKIE_MAX_AGE,
	defaultSelectionFor,
	getDefaultCountry,
	serializeSelection,
} from "./lib/competitions";
import { routing } from "./lib/i18n";

const intl = createMiddleware(routing);

export default function middleware(req: NextRequest) {
	const res = intl(req);
	// Solo la primera vez y en navegaciones de documento: las paginas siguen
	// siendo estaticas (la deteccion no cambia el HTML, solo deja la preferencia).
	const isDocument =
		req.headers.get("sec-fetch-dest") === "document" ||
		(req.headers.get("accept") ?? "").includes("text/html");
	if (isDocument && !req.cookies.has(COMPETITION_COOKIE)) {
		const country = getDefaultCountry({
			acceptLanguage: req.headers.get("accept-language"),
			ipCountry: req.headers.get("x-vercel-ip-country"),
		});
		res.cookies.set(
			COMPETITION_COOKIE,
			serializeSelection(defaultSelectionFor(country)),
			{
				path: "/",
				maxAge: COMPETITION_COOKIE_MAX_AGE,
				sameSite: "lax",
				secure: req.nextUrl.protocol === "https:",
			},
		);
	}
	return res;
}

export const config = {
	matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
