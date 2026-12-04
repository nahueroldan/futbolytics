"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/lib/i18n";
import type { TooltipSide } from "@/lib/ui/tooltip";
import { cn } from "@/lib/utils";
import { Tooltip } from "./tooltip";

type Common = {
	/** Texto del boton: es el aria-label y el contenido del tooltip. Obligatorio. */
	label: string;
	icon?: LucideIcon;
	/** Glifo propio en lugar de icono (por ejemplo el codigo de idioma). */
	glyph?: ReactNode;
	/** Contador visible junto al icono (se agrega al nombre accesible). */
	count?: number;
	variant?: "default" | "dark" | "fav";
	side?: TooltipSide;
	className?: string;
	iconClassName?: string;
};

type AsButton = Common & {
	href?: undefined;
	/** `submit` para confirmar un formulario (por defecto `button`). */
	type?: "button" | "submit";
	onClick?: () => void;
	pressed?: boolean;
	/** Opcion de un grupo `radiogroup`: `role="radio"` con aria-checked (en lugar de aria-pressed). */
	checked?: boolean;
	/** Para el tabindex itinerante de un radiogroup. */
	tabIndex?: number;
	expanded?: boolean;
	/** Anuncia que el boton abre un dialogo (`aria-haspopup`). */
	haspopup?: "dialog";
	controls?: string;
	disabled?: boolean;
};

type AsLink = Common & {
	href: string;
	locale?: string;
	hrefLang?: string;
	lang?: string;
	rel?: string;
};

export type IconButtonProps = AsButton | AsLink;

/**
 * Boton de icono de 44x44 minimo con tooltip. `label` es obligatorio: da el
 * nombre accesible y el texto del tooltip. Con `href` renderiza un enlace de
 * navegacion con el mismo aspecto. `disabled` usa aria-disabled para que siga
 * siendo enfocable y el tooltip explique por que no esta disponible.
 */
export function IconButton(props: IconButtonProps) {
	const { label, icon: Icon, glyph, count, variant = "default", side } = props;
	const name = count === undefined ? label : `${count} ${label}`;
	const cls = cn(
		"ibtn",
		variant === "dark" && "ibtn-dark on-dark",
		variant === "fav" && "ibtn-fav",
		props.className,
	);
	const inner = (
		<>
			{Icon ? (
				<span className="ibtn-icon">
					<Icon
						aria-hidden="true"
						className={cn("size-5", props.iconClassName)}
					/>
				</span>
			) : null}
			{glyph ? (
				<span aria-hidden="true" className="ibtn-icon">
					{glyph}
				</span>
			) : null}
			{count === undefined ? null : (
				<span aria-hidden="true" className="ibtn-count">
					{count}
				</span>
			)}
		</>
	);

	if (props.href !== undefined) {
		return (
			<Tooltip label={label} side={side}>
				<Link
					href={props.href}
					locale={props.locale}
					hrefLang={props.hrefLang}
					lang={props.lang}
					rel={props.rel}
					aria-label={name}
					className={cls}
				>
					{inner}
				</Link>
			</Tooltip>
		);
	}

	return (
		<Tooltip label={label} side={side}>
			{/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: aria-checked solo se escribe con role="radio" (prop checked) */}
			<button
				type={props.type ?? "button"}
				role={props.checked === undefined ? undefined : "radio"}
				aria-label={name}
				aria-checked={props.checked}
				aria-pressed={props.pressed}
				tabIndex={props.tabIndex}
				aria-expanded={props.expanded}
				aria-haspopup={props.haspopup}
				aria-controls={props.controls}
				aria-disabled={props.disabled ? true : undefined}
				onClick={props.disabled ? undefined : props.onClick}
				className={cls}
			>
				{inner}
			</button>
		</Tooltip>
	);
}
