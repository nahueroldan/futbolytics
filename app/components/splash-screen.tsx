"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useEffect, useState } from "react";

type SplashScreenProps = {
	children: React.ReactNode;
};

export function SplashScreen({ children }: SplashScreenProps) {
	const [show, setShow] = useState(true);
	const [exiting, setExiting] = useState(false);

	useEffect(() => {
		const dismissed = sessionStorage.getItem("splash-dismissed");
		if (dismissed === "true") {
			setShow(false);
			return;
		}

		const timer = setTimeout(() => {
			setExiting(true);
		}, 2500);

		return () => clearTimeout(timer);
	}, []);

	const handleExitComplete = () => {
		sessionStorage.setItem("splash-dismissed", "true");
		setShow(false);
	};

	if (!show) return <>{children}</>;

	return (
		<>
			<AnimatePresence onExitComplete={handleExitComplete}>
				{!exiting && (
					<motion.div
						key="splash"
						className="fixed inset-0 z-50 bg-black flex items-center justify-center"
						initial={{ x: 0 }}
						exit={{ x: "100%" }}
						transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}
					>
						<motion.div
							animate={{ rotate: 360 }}
							transition={{
								repeat: Number.POSITIVE_INFINITY,
								duration: 2,
								ease: "linear",
							}}
						>
							<Image
								src="/logos/logo-ball.png"
								alt="Futbolytics"
								width={96}
								height={96}
								priority
							/>
						</motion.div>
					</motion.div>
				)}
			</AnimatePresence>
			{children}
		</>
	);
}
