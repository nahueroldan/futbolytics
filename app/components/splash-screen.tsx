"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Trophy } from "lucide-react";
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
						className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center gap-6"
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
							<Trophy className="size-16 text-primary" />
						</motion.div>
						<motion.h1
							className="text-4xl font-bold text-white tracking-tight"
							initial={{ scale: 0.8, opacity: 0 }}
							animate={{ scale: 1, opacity: 1 }}
							transition={{ delay: 0.3, duration: 0.5 }}
						>
							Futbolytics
						</motion.h1>
						<motion.p
							className="text-sm text-white/50"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							transition={{ delay: 0.6, duration: 0.5 }}
						>
							Cargando...
						</motion.p>
					</motion.div>
				)}
			</AnimatePresence>
			{children}
		</>
	);
}
