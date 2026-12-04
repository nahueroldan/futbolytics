"use client";

import { Info, X } from "lucide-react";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./icon-button";

/** Desde este ancho (px) el contenido se muestra en la pagina y no hay boton. */
const WIDE_QUERY = "(min-width: 640px)";

/**
 * Informacion secundaria (leyendas, notas al pie). Desde 640px el contenido va
 * visible en la pagina, como siempre (`.info-wide`); por debajo se reemplaza por
 * una barra con un resumen de una linea y un `IconButton` de informacion (44px,
 * `aria-haspopup="dialog"`) que abre un `<dialog>` modal con el contenido
 * completo, como hoja inferior con manija.
 *
 * Sin duplicados visibles ni para lectores de pantalla: en movil el bloque ancho
 * es `display: none` y el dialogo solo existe en el DOM mientras esta abierto;
 * en escritorio la barra es `display: none` (y el dialogo se cierra si se agranda
 * la ventana). `<dialog>.showModal()` da la trampa de foco, Escape y el fondo
 * inerte; al cerrar el foco vuelve al boton.
 */
export function InfoDialog({
	title,
	label,
	closeLabel,
	summary,
	variant = "plate",
	wideTitle,
	className,
	children,
}: {
	/** Titulo del dialogo (h2, `aria-labelledby`). */
	title: string;
	/** Nombre accesible del boton ("Como leer esta tabla"). */
	label: string;
	/** Nombre accesible del boton de cerrar. */
	closeLabel: string;
	/** Linea corta siempre visible en movil (lo esencial de la leyenda). */
	summary?: ReactNode;
	/** `plate`: placa oscura al pie de una tabla; `note`: nota suelta sobre el fondo. */
	variant?: "plate" | "note";
	/** En escritorio, muestra `title` como encabezado sobre el contenido visible. */
	wideTitle?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const titleId = useId();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const barRef = useRef<HTMLDivElement>(null);

	// El dialogo solo se monta abierto: se muestra como modal al montarlo.
	useEffect(() => {
		if (!open) return;
		const d = dialogRef.current;
		if (d && !d.open) d.showModal();
	}, [open]);

	// Al agrandar la ventana el contenido pasa a estar visible en la pagina.
	useEffect(() => {
		const mq = window.matchMedia(WIDE_QUERY);
		const onChange = () => {
			if (mq.matches) dialogRef.current?.close();
		};
		mq.addEventListener("change", onChange);
		return () => mq.removeEventListener("change", onChange);
	}, []);

	const close = useCallback(() => dialogRef.current?.close(), []);

	// `close` se dispara con Escape, con el boton y con el scrim.
	const onClosed = () => {
		setOpen(false);
		barRef.current?.querySelector<HTMLElement>("button")?.focus();
	};

	return (
		<>
			<div className={cn("info-wide", className)}>
				{wideTitle ? (
					<h2 className="mb-1 font-semibold text-ink">{title}</h2>
				) : null}
				{children}
			</div>
			<div ref={barRef} className={cn("info-bar", `info-bar-${variant}`)}>
				{summary ? <p className="info-summary">{summary}</p> : null}
				<IconButton
					icon={Info}
					label={label}
					variant={variant === "plate" ? "dark" : "default"}
					haspopup="dialog"
					expanded={open}
					onClick={() => setOpen(true)}
				/>
			</div>
			{open ? (
				// biome-ignore lint/a11y/useKeyWithClickEvents: el clic en el scrim es un atajo; el teclado cierra con Escape (nativo)
				<dialog
					ref={dialogRef}
					aria-labelledby={titleId}
					className="info-sheet"
					onClose={onClosed}
					onClick={(e) => {
						// Un clic en el scrim (::backdrop) cae sobre el propio <dialog>.
						if (e.target === e.currentTarget) close();
					}}
				>
					<div className="info-sheet-head">
						<h2 id={titleId} className="display t-h3">
							{title}
						</h2>
						<IconButton icon={X} label={closeLabel} onClick={close} />
					</div>
					<div className="info-sheet-body">{children}</div>
				</dialog>
			) : null}
		</>
	);
}
