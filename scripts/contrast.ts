import { readFileSync } from "node:fs";
import { evaluate, readThemes } from "../lib/contrast";

// Uso: npx tsx scripts/contrast.ts  (sale con codigo 1 si algun par no cumple AA)
const css = readFileSync("app/globals.css", "utf8");
const { light, dark } = readThemes(css);
const results = [...evaluate("light", light), ...evaluate("dark", dark)];
for (const r of results) {
	console.log(
		`${r.ok ? "OK  " : "FAIL"} ${r.theme.padEnd(5)} ${r.ratio.toFixed(2).padStart(5)} (min ${r.min})  ${r.name}`,
	);
}
const bad = results.filter((r) => !r.ok);
console.log(
	`\n${results.length - bad.length}/${results.length} pares cumplen AA`,
);
process.exit(bad.length ? 1 : 0);
