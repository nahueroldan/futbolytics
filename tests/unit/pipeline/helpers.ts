import { readFileSync } from "node:fs";
import path from "node:path";

export function loadFixture<T = unknown>(name: string): T {
	return JSON.parse(
		readFileSync(
			path.resolve(__dirname, "../../fixtures/sources", name),
			"utf8",
		),
	) as T;
}
