"use client";

import {
	cloneElement,
	type ReactElement,
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import {
	pickHorizontalSide,
	pickSide,
	type TooltipSide,
	tooltipShift,
} from "@/lib/ui/tooltip";

type TriggerProps = { "aria-describedby"?: string };

/**
 * Tooltip sin dependencias. Aparece con hover y con foco de teclado (en tactil,
 * con el foco del tap, y se cierra solo), se cierra con Escape, no se sale del
 * viewport y solo anima opacity/transform. El hijo unico recibe
 * `aria-describedby`; el texto vive en un `role="tooltip"`.
 */
export function Tooltip({
	label,
	side = "top",
	children,
}: {
	label: string;
	side?: TooltipSide;
	children: ReactElement<TriggerProps>;
}) {
	const id = useId();
	const wrapRef = useRef<HTMLSpanElement>(null);
	const tipRef = useRef<HTMLSpanElement>(null);
	const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const lastPointer = useRef<string>("mouse");
	const [open, setOpen] = useState(false);
	const [actualSide, setActualSide] = useState<TooltipSide>(side);

	const close = useCallback(() => setOpen(false), []);

	useLayoutEffect(() => {
		if (!open) return;
		const wrap = wrapRef.current;
		const tip = tipRef.current;
		if (!wrap || !tip) return;
		const r = wrap.getBoundingClientRect();
		const w = tip.offsetWidth;
		const h = tip.offsetHeight;
		if (side === "left" || side === "right") {
			// A un costado: no tapa nada de arriba ni de abajo; sin desplazamiento.
			setActualSide(
				pickHorizontalSide(
					r.left,
					r.right,
					w,
					document.documentElement.clientWidth,
					side,
				),
			);
			tip.style.setProperty("--tip-shift", "0px");
			return;
		}
		setActualSide(pickSide(r.top, r.bottom, h, window.innerHeight, side));
		tip.style.setProperty(
			"--tip-shift",
			`${tooltipShift(r.left + r.width / 2, w, document.documentElement.clientWidth)}px`,
		);
	}, [open, side]);

	useEffect(
		() => () => {
			if (touchTimer.current) clearTimeout(touchTimer.current);
		},
		[],
	);

	const show = () => {
		if (touchTimer.current) clearTimeout(touchTimer.current);
		setOpen(true);
		if (lastPointer.current === "touch") {
			touchTimer.current = setTimeout(close, 1800);
		}
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: el wrapper solo escucha eventos que burbujean desde el control hijo
		<span
			ref={wrapRef}
			className="tip-wrap"
			onPointerDown={(e) => {
				lastPointer.current = e.pointerType;
				// Un clic o tap cierra el cartel: no queda pegado por el foco del mouse.
				close();
			}}
			onMouseEnter={() => {
				lastPointer.current = "mouse";
				show();
			}}
			onMouseLeave={close}
			onFocus={(e) => {
				// Foco de teclado (:focus-visible); el foco que deja un clic o tap no lo abre.
				let visible = true;
				try {
					visible = (e.target as HTMLElement).matches(":focus-visible");
				} catch {
					visible = true;
				}
				if (visible) show();
			}}
			onBlur={close}
			onKeyDown={(e) => {
				if (e.key === "Escape") close();
			}}
		>
			{cloneElement(children, { "aria-describedby": id })}
			<span
				ref={tipRef}
				id={id}
				role="tooltip"
				className="tip"
				data-side={actualSide}
				data-open={open}
			>
				<span className="tip-bubble">{label}</span>
			</span>
		</span>
	);
}
