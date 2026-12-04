import { expect, test } from "@playwright/test";

// La pagina de estadisticas se quito: sus URLs viejas redirigen para siempre a /equipos.
for (const locale of ["es", "en"]) {
	for (const sufijo of ["", "/apertura", "/anual"]) {
		const ruta = `/${locale}/estadisticas${sufijo}`;
		test(`redireccion: ${ruta} responde 301 hacia /${locale}/equipos`, async ({
			request,
		}) => {
			const res = await request.get(ruta, { maxRedirects: 0 });
			expect(res.status()).toBe(301);
			expect(new URL(res.headers().location, "http://x").pathname).toBe(
				`/${locale}/equipos`,
			);
		});
	}
}
