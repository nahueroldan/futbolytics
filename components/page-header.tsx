import type { ReactNode } from "react";

/** Cabecera con titulo grande; hoy solo la usan las fichas de equipo y las secciones en construccion. */
export function PageHeader({
	title,
	lead,
	children,
}: {
	title: ReactNode;
	lead?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<header className="page-hero mb-8">
			<h1 className="display t-page">{title}</h1>
			{lead ? (
				<div className="mt-3 max-w-[60ch] text-base text-muted sm:text-lg">
					{lead}
				</div>
			) : null}
			{children}
		</header>
	);
}
