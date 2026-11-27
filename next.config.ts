import createNextIntlPlugin from "next-intl/plugin";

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
	async headers() {
		return ["/crests", "/logos", "/competitions"].map((dir) => ({
			source: `${dir}/:path*`,
			headers: STATIC_CACHE,
		}));
	},
};

export default withNextIntl(nextConfig);
