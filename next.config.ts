import createNextIntlPlugin from "next-intl/plugin";
import { competitionRootRedirect, legacyRedirects } from "./lib/competitions";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
// Los escudos y logos casi no cambian: sin esto llevan max-age=0 y cada vista
// paga una revalidacion (304) por imagen, que cuenta como CDN request. Si un
// escudo cambia, se renombra el archivo.
const STATIC_CACHE = [
	{
		key: "Cache-Control",
		value: "public, max-age=2592000, stale-while-revalidate=86400",
	},
];

const nextConfig = {
	// Carpeta de salida del build. Solo la cambia el E2E para levantar un segundo
	// servidor (otra base, otro estado) sin pisar el `.next` del primero.
	distDir: process.env.NEXT_DIST_DIR || ".next",
	// La pagina de estadisticas se quito: se conservan las URLs viejas.
	async redirects() {
		return [
			{
				source: "/:locale(es|en)/estadisticas",
				destination: "/:locale/equipos",
				statusCode: 301,
			},
			{
				source: "/:locale(es|en)/estadisticas/:path*",
				destination: "/:locale/equipos",
				statusCode: 301,
			},
			// Rutas por competencia: las URLs viejas (/es/tablas...) van a la LPF
			// y la raiz de una competencia va a sus tablas (ver lib/competitions.ts).
			...legacyRedirects(),
			competitionRootRedirect(),
		];
	},
	async headers() {
		return ["/crests", "/logos", "/competitions"].map((dir) => ({
			source: `${dir}/:path*`,
			headers: STATIC_CACHE,
		}));
	},
};

export default withNextIntl(nextConfig);
