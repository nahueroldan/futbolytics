import { describe, expect, it } from "vitest";
import { lineupInvalidIsSystemic } from "../../../scripts/pipeline/sync-lineups";

describe("lineupInvalidIsSystemic", () => {
	it("un invalido aislado no es sistemico", () => {
		expect(
			lineupInvalidIsSystemic({ matchesInvalid: 1, matchesWritten: 59 }),
		).toBe(false);
		expect(
			lineupInvalidIsSystemic({ matchesInvalid: 2, matchesWritten: 0 }),
		).toBe(false);
	});
	it("3 o mas y el 20 % o mas de lo intentado es sistemico", () => {
		expect(
			lineupInvalidIsSystemic({ matchesInvalid: 3, matchesWritten: 12 }),
		).toBe(true);
		expect(
			lineupInvalidIsSystemic({ matchesInvalid: 3, matchesWritten: 57 }),
		).toBe(false);
		expect(
			lineupInvalidIsSystemic({ matchesInvalid: 30, matchesWritten: 30 }),
		).toBe(true);
	});
});
