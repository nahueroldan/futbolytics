import Image from "next/image";

export function Header() {
	return (
		<header className="sticky top-0 z-30 flex items-center justify-center px-4 lg:px-8 py-4 border-b border-white/5 bg-sidebar backdrop-blur-md shadow-md shadow-black/20">
			<Image
				src="/logos/logo-large.png"
				alt="Futbolytics"
				width={180}
				height={40}
				priority
			/>
		</header>
	);
}
