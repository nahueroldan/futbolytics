import { Compass } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { compHref, DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import { Link } from "@/lib/i18n";

/** 404 dentro del layout del idioma: traducido, con menu y pie. */
export default async function NotFound() {
	const t = await getTranslations("NotFound");
	return (
		<>
			<PageHeader title={t("title")} />
			<section className="card max-w-2xl p-6 sm:p-8">
				<p className="flex items-center gap-2 text-lg">
					<Compass aria-hidden className="size-5 shrink-0 text-accent" />
					{t("body")}
				</p>
				<p className="mt-5 flex flex-wrap gap-3">
					<Link
						href="/"
						className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-raised px-4 text-sm font-semibold no-underline hover:border-accent"
					>
						{t("home")}
					</Link>
					<Link
						href={compHref(DEFAULT_COMPETITION_KEY, "tablas")}
						className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-raised px-4 text-sm font-semibold no-underline hover:border-accent"
					>
						{t("tables")}
					</Link>
				</p>
			</section>
		</>
	);
}
