import { describe, expect, it } from "vitest";
import { pickHorizontalSide, pickSide, tooltipShift } from "@/lib/ui/tooltip";

describe("tooltipShift", () => {
	it("centrado: sin desplazamiento", () => {
		expect(tooltipShift(200, 100, 400)).toBe(0);
	});
	it("pegado a la izquierda: empuja a la derecha", () => {
		expect(tooltipShift(20, 100, 400)).toBe(8 - (20 - 50));
	});
	it("pegado a la derecha: empuja a la izquierda", () => {
		expect(tooltipShift(390, 100, 400)).toBe(400 - 8 - 440);
	});
	it("mas ancho que el viewport: alinea a la izquierda", () => {
		expect(tooltipShift(100, 500, 360)).toBe(8 - (100 - 250));
	});
});

describe("pickSide", () => {
	it("usa el preferido si entra", () => {
		expect(pickSide(100, 144, 30, 800, "top")).toBe("top");
		expect(pickSide(100, 144, 30, 800, "bottom")).toBe("bottom");
	});
	it("invierte si no entra", () => {
		expect(pickSide(10, 54, 30, 800, "top")).toBe("bottom");
		expect(pickSide(700, 744, 60, 760, "bottom")).toBe("top");
	});
	it("si no entra en ninguno, el lado con mas lugar", () => {
		expect(pickSide(100, 140, 500, 300, "top")).toBe("bottom");
	});
});

describe("pickHorizontalSide", () => {
	it("usa el preferido si entra", () => {
		expect(pickHorizontalSide(150, 194, 120, 375, "right")).toBe("right");
		expect(pickHorizontalSide(200, 244, 120, 375, "left")).toBe("left");
	});
	it("invierte si no entra", () => {
		expect(pickHorizontalSide(300, 344, 120, 375, "right")).toBe("left");
		expect(pickHorizontalSide(20, 64, 120, 375, "left")).toBe("right");
	});
	it("si no entra en ninguno, el lado con mas lugar", () => {
		expect(pickHorizontalSide(100, 144, 300, 300, "right")).toBe("right");
		expect(pickHorizontalSide(200, 244, 300, 300, "right")).toBe("left");
	});
});
