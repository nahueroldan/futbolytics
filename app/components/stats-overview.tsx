import { Calendar, Goal, Trophy, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatItemProps {
	icon: React.ReactNode;
	label: string;
	value: string;
	sublabel: string;
	colorClass: string;
}

function StatItem({ icon, label, value, sublabel, colorClass }: StatItemProps) {
	return (
		<Card
			className={cn(
				"border-border/60 shadow-sm overflow-hidden group transition-all duration-200 hover:scale-[1.02] hover:shadow-md",
			)}
		>
			<CardContent className="p-4 flex items-center gap-4">
				<div
					className={cn(
						"size-12 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110",
						colorClass,
					)}
				>
					{icon}
				</div>
				<div>
					<p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
						{label}
					</p>
					<p className="text-2xl font-bold text-foreground">{value}</p>
					<p className="text-xs text-muted-foreground">{sublabel}</p>
				</div>
			</CardContent>
		</Card>
	);
}

export async function StatsOverview() {
	const t = await getTranslations("Stats");

	const stats = [
		{
			icon: <Calendar className="size-6 text-white" />,
			label: t("matchday"),
			value: "15",
			sublabel: "de 38",
			colorClass: "bg-primary",
		},
		{
			icon: <Trophy className="size-6 text-white" />,
			label: t("leader"),
			value: "Racing",
			sublabel: "32 pts",
			colorClass: "bg-chart-4",
		},
		{
			icon: <Users className="size-6 text-white" />,
			label: t("teams"),
			value: "30",
			sublabel: "Liga Profesional",
			colorClass: "bg-chart-2",
		},
		{
			icon: <Goal className="size-6 text-white" />,
			label: t("goals"),
			value: "420",
			sublabel: "esta temporada",
			colorClass: "bg-chart-3",
		},
	];

	return (
		<div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
			{stats.map((s) => (
				<StatItem key={s.label} {...s} />
			))}
		</div>
	);
}
