import type { MetadataRoute } from "next";

// TODO: cuando haya dominio definitivo, definir SITE_URL (Vercel/GitHub vars) para
// declarar el sitemap. Sin SITE_URL no se emite `sitemap`: no se inventa un dominio.
export default function robots(): MetadataRoute.Robots {
	const site = process.env.SITE_URL?.replace(/\/$/, "");
	return {
		rules: { userAgent: "*", allow: "/" },
		...(site ? { sitemap: `${site}/sitemap.xml` } : {}),
	};
}
