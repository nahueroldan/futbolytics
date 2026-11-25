import { Hammer } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "./page-header";

/** Estado honesto para secciones sin datos verificados: sin numeros inventados. */
export function PendingPage({
	title,
	status,
	body,
	next,
	syncedAt,
}: {
	title: string;
	status: string;
	body: ReactNode;
	next: ReactNode;
	syncedAt: string | null;
}) {
	return (
		<>
			<PageHeader title={title} syncedAt={syncedAt} showFreshness={false} />
			<section
				aria-labelledby="estado"
				className="max-w-2xl border border-line bg-surface p-6 sm:p-8"
			>
				<p className="inline-flex items-center gap-2 border border-accent px-2 py-1 text-sm font-bold text-accent">
					<Hammer aria-hidden className="size-4" />
					<span id="estado">{status}</span>
				</p>
				<div className="mt-4 space-y-3 text-lg">{body}</div>
				<div className="mt-6 text-muted">{next}</div>
			</section>
		</>
	);
}
