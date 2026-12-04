import { describe, expect, it } from "vitest";
import {
	buildRevalidateBody,
	compTag,
	isValidRevalidateTag,
	MAX_REVALIDATE_TAGS,
	parseRevalidateBody,
} from "@/lib/revalidate-tags";

describe("isValidRevalidateTag (whitelist)", () => {
	it.each([
		"teams",
		"comp:ar/liga-profesional",
		"comp:uefa/champions-league",
		"comp:ar/copa-2026",
	])("acepta %s", (tag) => {
		expect(isValidRevalidateTag(tag)).toBe(true);
	});

	it.each([
		"",
		"TEAMS",
		"team",
		"comp:",
		"comp:ar",
		"comp:ar/",
		"comp:AR/liga-profesional",
		"comp:a/liga",
		"comp:abcdefghijklm/liga",
		"comp:ar/Liga",
		"comp:ar/liga profesional",
		"comp:ar/liga/extra",
		"comp:ar/liga\n",
		"_N_T_/layout",
		"comp:../etc",
		42,
		null,
		undefined,
		{},
	])("rechaza %j", (tag) => {
		expect(isValidRevalidateTag(tag)).toBe(false);
	});
});

describe("parseRevalidateBody", () => {
	it("sin body o sin campo tags es la invalidacion global", () => {
		expect(parseRevalidateBody(undefined)).toEqual({ kind: "global" });
		expect(parseRevalidateBody(null)).toEqual({ kind: "global" });
		expect(parseRevalidateBody({})).toEqual({ kind: "global" });
	});

	it("filtra por whitelist, deduplica y cuenta los ignorados", () => {
		expect(
			parseRevalidateBody({
				tags: ["comp:ar/liga-profesional", "teams", "teams", "x", 3],
			}),
		).toEqual({
			kind: "tags",
			tags: ["comp:ar/liga-profesional", "teams"],
			ignored: 3,
		});
	});

	it("es invalido si no queda ningun tag valido, hay demasiados o el tipo no corresponde", () => {
		expect(parseRevalidateBody({ tags: [] })).toEqual({ kind: "invalid" });
		expect(parseRevalidateBody({ tags: ["nope"] })).toEqual({
			kind: "invalid",
		});
		expect(parseRevalidateBody({ tags: "teams" })).toEqual({ kind: "invalid" });
		expect(parseRevalidateBody(["teams"])).toEqual({ kind: "invalid" });
		expect(parseRevalidateBody("teams")).toEqual({ kind: "invalid" });
		expect(
			parseRevalidateBody({
				tags: Array.from({ length: MAX_REVALIDATE_TAGS + 1 }, () => "teams"),
			}),
		).toEqual({ kind: "invalid" });
	});
});

describe("buildRevalidateBody", () => {
	it("arma comp:<clave> sin repetir y suma teams solo si cambiaron", () => {
		expect(
			buildRevalidateBody({
				competitions: ["ar/liga-profesional", "ar/liga-profesional"],
			}),
		).toEqual({ tags: ["comp:ar/liga-profesional"] });
		expect(
			buildRevalidateBody({
				competitions: ["ar/liga-profesional"],
				teamsChanged: true,
			}),
		).toEqual({ tags: ["comp:ar/liga-profesional", "teams"] });
	});

	it("sin competencias con cambios no hay body", () => {
		expect(buildRevalidateBody({ competitions: [], teamsChanged: true })).toBe(
			null,
		);
	});

	it("todo lo que arma pasa la whitelist", () => {
		const body = buildRevalidateBody({
			competitions: ["ar/liga-profesional"],
			teamsChanged: true,
		});
		expect(body?.tags.every(isValidRevalidateTag)).toBe(true);
		expect(compTag("ar/liga-profesional")).toBe("comp:ar/liga-profesional");
	});
});
