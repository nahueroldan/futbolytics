import { Hammer } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "./page-header";

/** Estado honesto para secciones sin datos verificados: sin numeros inventados. */
export function PendingPage({
	title,
	status,
	body,
}: {
	title: string;
	status: string;
	body: ReactNode;
}) {
	return (
		<>
			<PageHeader title={title} />
			<section aria-labelledby="estado" className="card max-w-2xl p-6 sm:p-8">
				<p className="inline-flex items-center gap-2 rounded-full border border-accent px-3 py-1 text-sm font-bold text-accent">
					<Hammer aria-hidden className="size-4" />
					<span id="estado">{status}</span>
				</p>
				<div className="mt-4 space-y-3 text-lg">{body}</div>
			</section>
		</>
	);
}
