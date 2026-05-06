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

export function MatchCard({
	homeTeam,
	awayTeam,
	homeScore,
	awayScore,
	status,
	date,
	minute,
}: MatchCardProps) {
	const isLive = status === "live";
	const isFinished = status === "finished";
	const time = new Date(date).toLocaleTimeString("es-AR", {
		hour: "2-digit",
		minute: "2-digit",
	});

	return (
		<div
			className={cn(
				"flex items-center justify-between p-3 rounded-xl border border-[var(--border)]",
				"hover:bg-[var(--muted)]/50 transition-colors",
				isLive && "border-l-4 border-l-[var(--primary)]",
			)}
		>
			<div className="flex-1 text-right mr-3">
				<p className="font-medium text-sm truncate">
					{homeTeam.short_code || homeTeam.name}
				</p>
			</div>
			<div className="flex flex-col items-center min-w-[80px]">
				<span className="text-lg font-bold tabular-nums">
					{isFinished ? `${homeScore} - ${awayScore}` : time}
				</span>
				<Badge
					variant={isLive ? "default" : "secondary"}
					className="text-xs mt-1"
				>
					{isLive ? `'${minute || 0}` : isFinished ? "Final" : "Prog."}
				</Badge>
			</div>
			<div className="flex-1 text-left ml-3">
				<p className="font-medium text-sm truncate">
					{awayTeam.short_code || awayTeam.name}
				</p>
			</div>
		</div>
	);
}
