import { describe, expect, it } from "vitest";
import {
	DEFAULT_HOME_LAYOUT,
	HOME_LAYOUT_INIT_SCRIPT,
	HOME_LAYOUT_KEY,
	homeLayoutAttrs,
	parseHomeLayout,
	readHomeLayout,
	serializeHomeLayout,
	writeHomeLayout,
} from "@/lib/ui/home-layout";

describe("parseHomeLayout", () => {
	it("sin valor guardado: defaults", () => {
		expect(parseHomeLayout(null)).toEqual(DEFAULT_HOME_LAYOUT);
		expect(parseHomeLayout("")).toEqual(DEFAULT_HOME_LAYOUT);
	});
	it("lee una preferencia valida", () => {
		expect(parseHomeLayout('{"v":1,"results":3,"upcoming":2}')).toEqual({
			results: 3,
			upcoming: 2,
		});
		expect(parseHomeLayout('{"v":1,"results":2,"upcoming":"auto"}')).toEqual({
			results: 2,
			upcoming: "auto",
		});
	});
	it("valores corruptos: defaults", () => {
		for (const raw of [
			"{",
			"null",
			"[]",
			"3",
			'"x"',
			'{"results":3}',
			'{"v":2,"results":3,"upcoming":3}',
		]) {
			expect(parseHomeLayout(raw)).toEqual(DEFAULT_HOME_LAYOUT);
		}
	});
	it("valida por campo: lo invalido cae al default y lo valido se conserva", () => {
		expect(parseHomeLayout('{"v":1,"results":7,"upcoming":3}')).toEqual({
			results: 1,
			upcoming: 3,
		});
		expect(parseHomeLayout('{"v":1,"results":"2","upcoming":"zzz"}')).toEqual(
			DEFAULT_HOME_LAYOUT,
		);
		expect(parseHomeLayout('{"v":1,"results":2,"upcoming":0}')).toEqual({
			results: 2,
			upcoming: "auto",
		});
	});
});

describe("serializeHomeLayout", () => {
	it("el default se guarda como null (borra la clave)", () => {
		expect(serializeHomeLayout(DEFAULT_HOME_LAYOUT)).toBeNull();
	});
	it("ida y vuelta", () => {
		for (const results of [1, 2, 3] as const) {
			for (const upcoming of ["auto", 1, 2, 3] as const) {
				const raw = serializeHomeLayout({ results, upcoming });
				expect(parseHomeLayout(raw)).toEqual({ results, upcoming });
			}
		}
	});
});

describe("read/write con storage", () => {
	const mem = () => {
		const m = new Map<string, string>();
		return {
			getItem: (k: string) => m.get(k) ?? null,
			setItem: (k: string, v: string) => void m.set(k, v),
			removeItem: (k: string) => void m.delete(k),
		};
	};
	it("escribe, lee y devuelve el mismo objeto mientras no cambie (snapshot estable)", () => {
		const s = mem();
		expect(writeHomeLayout(s, { results: 2, upcoming: 3 })).toBe(true);
		expect(s.getItem(HOME_LAYOUT_KEY)).toContain('"results":2');
		const a = readHomeLayout(s);
		expect(a).toEqual({ results: 2, upcoming: 3 });
		expect(readHomeLayout(s)).toBe(a);
		writeHomeLayout(s, DEFAULT_HOME_LAYOUT);
		expect(s.getItem(HOME_LAYOUT_KEY)).toBeNull();
		expect(readHomeLayout(s)).toEqual(DEFAULT_HOME_LAYOUT);
	});
	it("storage que lanza o inexistente: defaults y false, sin excepcion", () => {
		const boom = () => {
			throw new Error("bloqueado");
		};
		const roto = { getItem: boom, setItem: boom, removeItem: boom };
		expect(readHomeLayout(roto)).toEqual(DEFAULT_HOME_LAYOUT);
		expect(writeHomeLayout(roto, { results: 3, upcoming: 3 })).toBe(false);
		expect(readHomeLayout(null)).toEqual(DEFAULT_HOME_LAYOUT);
		expect(writeHomeLayout(null, { results: 3, upcoming: 3 })).toBe(false);
	});
});

describe("homeLayoutAttrs", () => {
	it("auto no escribe atributo de proximos", () => {
		expect(homeLayoutAttrs({ results: 2, upcoming: "auto" })).toEqual({
			"data-home-results": "2",
			"data-home-upcoming": null,
		});
		expect(homeLayoutAttrs({ results: 1, upcoming: 3 })).toEqual({
			"data-home-results": "1",
			"data-home-upcoming": "3",
		});
	});
});

describe("HOME_LAYOUT_INIT_SCRIPT", () => {
	function run(raw: string | null | "throw") {
		const attrs: Record<string, string> = {};
		const document = {
			documentElement: {
				setAttribute: (k: string, v: unknown) => {
					attrs[k] = String(v);
				},
			},
		};
		const localStorage = {
			getItem: () => {
				if (raw === "throw") throw new Error("x");
				return raw;
			},
		};
		new Function("document", "localStorage", HOME_LAYOUT_INIT_SCRIPT)(
			document,
			localStorage,
		);
		return attrs;
	}
	it("escribe lo mismo que homeLayoutAttrs", () => {
		const attrs = run(serializeHomeLayout({ results: 3, upcoming: 2 }));
		expect(attrs).toEqual({
			"data-home-results": "3",
			"data-home-upcoming": "2",
		});
	});
	it("sin valor, corrupto o con storage bloqueado: no escribe ni lanza", () => {
		expect(run(null)).toEqual({});
		expect(run("{")).toEqual({});
		expect(run("throw")).toEqual({});
		expect(run('{"v":9,"results":3}')).toEqual({});
		expect(run('{"v":1,"results":9,"upcoming":"auto"}')).toEqual({});
	});
});
