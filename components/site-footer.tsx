import { competitionKey, getLiveCompetitions } from "@/lib/competitions";
import { getLastSuccessfulSync } from "@/lib/data";
import { FooterStamp } from "./footer-stamp";

/**
 * Pie del sitio: solo la hora de los datos y el copyright del dueño.
 * La hora sale del ultimo sync exitoso de la competencia mostrada (`FooterStamp`
 * elige entre las de todas las competencias publicas); sin sync registrado no se
 * muestra.
 */
export async function SiteFooter() {
	const stamps = Object.fromEntries(
		await Promise.all(
			getLiveCompetitions().map(
				async (c) =>
					[
						competitionKey(c),
						await getLastSuccessfulSync(competitionKey(c)),
					] as const,
			),
		),
	);
	const year = new Date().getFullYear();
	return (
		<footer className="mt-16 border-t-4 border-bar-accent bg-pitch-deep text-chalk">
			<div className="mx-auto flex max-w-6xl flex-col gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(env(safe-area-inset-bottom)+7rem)] lg:pb-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] pt-8 text-sm text-chalk/80">
				<FooterStamp stamps={stamps} />
				<p>
					© {year} Futbolytics ·{" "}
					<a
						href="https://nahuroldan.dev"
						rel="noopener"
						className="site-footer-link font-medium text-chalk underline"
					>
						nahuroldan.dev
					</a>
				</p>
			</div>
		</footer>
	);
}
