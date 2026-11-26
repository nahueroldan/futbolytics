import type { CountryCode } from "@/lib/competitions";

/** Banderas como SVG inline simple (sin imagenes externas). Decorativas: el nombre va al lado. */
export function CountryFlag({
	code,
	className,
}: {
	code: CountryCode;
	className?: string;
}) {
	switch (code) {
		case "AR":
			return (
				<svg
					aria-hidden="true"
					viewBox="0 0 24 16"
					width="24"
					height="16"
					className={className}
				>
					<rect width="24" height="16" fill="#74acdf" />
					<rect y="5.33" width="24" height="5.34" fill="#ffffff" />
					<circle cx="12" cy="8" r="1.7" fill="#f6b40e" />
					<rect
						width="24"
						height="16"
						fill="none"
						stroke="#00000033"
						strokeWidth="1"
					/>
				</svg>
			);
	}
}
