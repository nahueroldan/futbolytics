import { fadeInUp } from "@/app/lib/animations";
import { getStandings } from "@/app/lib/data";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export async function StandingsCard() {
	const [zoneA, zoneB, promedios, anual] = await Promise.all([
		getStandings("A"),
		getStandings("B"),
		getStandings("Promedios - Relegation"),
		getStandings("Tabla Anual - Tabla Anual"),
	]);

	return (
		<Card className={fadeInUp}>
			<CardHeader>
				<CardTitle className="text-lg">Tabla de Posiciones</CardTitle>
			</CardHeader>
			<CardContent>
				<Tabs defaultValue="A">
					<TabsList className="w-full">
						<TabsTrigger value="A" className="flex-1">
							Zona A
						</TabsTrigger>
						<TabsTrigger value="B" className="flex-1">
							Zona B
						</TabsTrigger>
						<TabsTrigger value="promedios" className="flex-1">
							Promedios
						</TabsTrigger>
						<TabsTrigger value="anual" className="flex-1">
							Anual
						</TabsTrigger>
					</TabsList>
					{(["A", "B", "promedios", "anual"] as const).map((tab) => {
						const data =
							tab === "A"
								? zoneA
								: tab === "B"
									? zoneB
									: tab === "promedios"
										? promedios
										: anual;
						return (
							<TabsContent key={tab} value={tab}>
								<div className="overflow-x-auto">
									<table className="w-full text-sm">
										<thead>
											<tr className="text-[var(--muted-foreground)] border-b border-[var(--border)]">
												<th className="text-left py-2 w-8">#</th>
												<th className="text-left py-2">Equipo</th>
												<th className="text-center py-2 w-10">PTS</th>
												<th className="text-center py-2 w-8">PJ</th>
												<th className="text-center py-2 w-8">G</th>
												<th className="text-center py-2 w-8">E</th>
												<th className="text-center py-2 w-8">P</th>
												<th className="text-center py-2 w-10">DG</th>
											</tr>
										</thead>
										<tbody>
											{data.map((row) => (
												<tr
													key={row.team.id}
													className="border-b border-[var(--border)] hover:bg-[var(--muted)]/50"
												>
													<td className="py-2 font-medium">{row.position}</td>
													<td className="py-2">
														<div className="flex items-center gap-2">
															<span className="font-medium truncate max-w-[120px]">
																{row.team.short_code || row.team.name}
															</span>
														</div>
													</td>
													<td className="text-center font-bold">
														{row.points}
													</td>
													<td className="text-center">{row.played}</td>
													<td className="text-center">{row.won}</td>
													<td className="text-center">{row.drawn}</td>
													<td className="text-center">{row.lost}</td>
													<td className="text-center">
														<Badge
															variant={
																row.goal_difference > 0
																	? "default"
																	: row.goal_difference < 0
																		? "destructive"
																		: "secondary"
															}
														>
															{row.goal_difference > 0 ? "+" : ""}
															{row.goal_difference}
														</Badge>
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
							</TabsContent>
						);
					})}
				</Tabs>
			</CardContent>
		</Card>
	);
}
