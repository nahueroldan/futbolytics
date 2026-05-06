import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface MatchCardProps {
	homeTeam: {
		name: string;
		short_code?: string | null;
		logo_url?: string | null;
	};
	awayTeam: {
		name: string;
		short_code?: string | null;
		logo_url?: string | null;
	};
	homeScore: number | null;
	awayScore: number | null;
	status: string;
	date: string;
	minute?: number | null;
}

export async function MatchCard({
	homeTeam,
	awayTeam,
	homeScore,
	awayScore,
	status,
	date,
	minute,
}: MatchCardProps) {
	const t = await getTranslations("Fixtures");
	const isLive = status === "live";
	const isFinished = status === "finished";
	const time = new Date(date).toLocaleTimeString("es-AR", {
		hour: "2-digit",
		minute: "2-digit",
	});

	return (
		<div
			className={cn(
				"flex items-center justify-between p-3.5 rounded-xl border transition-all duration-200",
				"bg-card hover:shadow-lg hover:-translate-y-0.5 hover:border-border/80",
				isLive
					? "border-l-[3px] border-l-primary shadow-sm shadow-primary/10"
					: "border-border/60",
			)}
		>
			<div className="flex-1 flex items-center justify-end gap-2.5 mr-3 min-w-0">
				<p className="font-medium text-sm truncate text-right">
					{homeTeam.short_code || homeTeam.name}
				</p>
				{homeTeam.logo_url && (
					<img
						src={homeTeam.logo_url}
						alt={homeTeam.name}
						className="size-5 object-contain shrink-0"
					/>
				)}
			</div>
			<div className="flex flex-col items-center min-w-[80px]">
				<span
					className={cn(
						"text-lg font-bold tabular-nums",
						isLive ? "text-primary" : "text-foreground",
					)}
				>
					{isFinished ? `${homeScore} - ${awayScore}` : time}
				</span>
				<Badge
					variant={isLive ? "default" : "secondary"}
					className={cn(
						"text-[10px] mt-1 font-semibold tracking-wide",
						isLive && "animate-pulse-live",
					)}
				>
					{isLive
						? `${minute || 0}'`
						: isFinished
							? t("finished")
							: t("scheduled")}
				</Badge>
			</div>
			<div className="flex-1 flex items-center justify-start gap-2.5 ml-3 min-w-0">
				{awayTeam.logo_url && (
					<img
						src={awayTeam.logo_url}
						alt={awayTeam.name}
						className="size-5 object-contain shrink-0"
					/>
				)}
				<p className="font-medium text-sm truncate">
					{awayTeam.short_code || awayTeam.name}
				</p>
			</div>
		</div>
	);
}
