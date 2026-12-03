/**
 * Calcula los colores dominantes de cada escudo (se leen las versiones HD de
 * public/crests/hd/, las mas fieles) y escribe
 * lib/teams/colors.json con { [slug]: { colors, primary, secondary } }.
 *
 *   npm run crests:colors
 *
 * Algoritmo en lib/teams/color-utils.ts. Despues del calculo se aplican los
 * OVERRIDES manuales de abajo: los escudos con mucho blanco/negro o con
 * degradados confunden al algoritmo, asi que los corregimos a mano tras
 * revisar la hoja de contactos. Cada override documenta por que existe.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { dominantColors } from "../../lib/teams/color-utils";

const ROOT = path.resolve(__dirname, "../..");
const CRESTS_DIR = path.join(ROOT, "public/crests");
const HD_DIR = path.join(CRESTS_DIR, "hd");
const OUT_FILE = path.join(ROOT, "lib/teams/colors.json");
const SAMPLE_SIZE = 96;

/**
 * Overrides manuales (colores del club, ordenados por area aproximada).
 *
 * Motivos: el algoritmo descarta casi blancos y casi negros, asi que los
 * escudos rayados con blanco (River, Racing, Independiente...) salen sin su
 * blanco y con grises o rosas de antialiasing; los blanquinegros (Central
 * Cordoba, Riestra, Gimnasia de Mendoza) salen grises; y Aldosivi, Belgrano,
 * Gimnasia LP, Platense, Boca, Argentinos y Rosario Central traen manchas de sombra o detalle.
 * Los hex salen de los pixeles del propio escudo; el blanco es #ffffff y el
 * negro #000000. Los que no estan aca (Atletico Tucuman, Defensa y Justicia,
 * San Lorenzo) salen bien del algoritmo y se dejan automaticos.
 */
export const OVERRIDES: Record<string, string[]> = {
	"argentinos-juniors": ["#1260a5", "#eb2e34"], // azul y rojo; sin el celeste claro del aro
	"boca-juniors": ["#07458c", "#f9b919"], // azul y amarillo; sin el oliva del antialiasing
	aldosivi: ["#eec709", "#048a40"], // amarillo y verde; sin la sombra marron
	banfield: ["#01a162", "#ffffff"], // verde y blanco
	"barracas-central": ["#e40c19", "#ffffff"], // rojo y blanco; sin rosa de antialiasing
	belgrano: ["#0ba0d7", "#ffffff"], // celeste y blanco; sin el gris del borde
	"central-cordoba-sde": ["#000000", "#ffffff"], // blanquinegro
	"deportivo-riestra": ["#000000", "#ffffff"], // blanquinegro
	"estudiantes-de-la-plata": ["#ed1e27", "#ffffff"], // rojo y blanco; sin dorado de la estrella
	"estudiantes-rio-cuarto": ["#038dd5", "#ffffff"], // azul y blanco; sin grises
	"gimnasia-la-plata": ["#0b4467", "#ffffff"], // azul y blanco; el laurel verde es detalle
	"gimnasia-mendoza": ["#000000", "#ffffff"], // blanquinegro
	huracan: ["#ef2824", "#ffffff"], // rojo y blanco; sin rosa ni estrellas
	independiente: ["#bf0913", "#ffffff"], // rojo y blanco
	"independiente-rivadavia": ["#2a1b72", "#ffffff"], // azul oscuro y blanco
	instituto: ["#e42233", "#ffffff"], // rojo y blanco
	lanus: ["#751e30", "#ffffff"], // granate y blanco
	"newells-old-boys": ["#c8151a", "#000000"], // rojo y negro
	platense: ["#4e2507", "#ffffff"], // marron y blanco
	"racing-club": ["#0ca5e2", "#ffffff"], // celeste y blanco
	"river-plate": ["#e3221c", "#ffffff"], // rojo y blanco
	"rosario-central": ["#0b5084", "#f4e044"], // azul y amarillo; sin el verde del laurel
	"sarmiento-junin": ["#02834a", "#ffffff"], // verde y blanco
	talleres: ["#051e46", "#ffffff"], // azul marino y blanco
	tigre: ["#00468f", "#ff0928"], // azul y rojo; sin el rosa de antialiasing que el HD agrega como 3er color
	union: ["#fa0b14", "#ffffff"], // rojo y blanco
	"velez-sarsfield": ["#0763ad", "#ffffff"], // azul y blanco
};

async function main() {
	const files = (await readdir(CRESTS_DIR))
		.filter((f) => f.endsWith(".webp"))
		.sort();
	// El patron de bandas de la camiseta es un dato manual: se conserva al regenerar.
	const previous = JSON.parse(await readFile(OUT_FILE, "utf8")) as Record<
		string,
		{ pattern?: string }
	>;
	const out: Record<
		string,
		{ colors: string[]; primary: string; secondary: string; pattern?: string }
	> = {};
	for (const file of files) {
		const slug = file.replace(/\.webp$/, "");
		const { data } = await sharp(await readFile(path.join(HD_DIR, file)))
			.ensureAlpha()
			.resize(SAMPLE_SIZE, SAMPLE_SIZE, { fit: "inside" })
			.raw()
			.toBuffer({ resolveWithObject: true });
		const auto = dominantColors(data, 4);
		const colors = OVERRIDES[slug] ?? auto.colors;
		out[slug] = {
			colors,
			primary: colors[0],
			secondary: colors[1] ?? colors[0],
			pattern: previous[slug]?.pattern,
		};
		console.log(
			`${slug.padEnd(26)} ${colors.join(" ")}${OVERRIDES[slug] ? "  (override)" : ""}`,
		);
	}
	await writeFile(OUT_FILE, `${JSON.stringify(out, null, "\t")}\n`);
	console.log(
		`Escrito ${path.relative(ROOT, OUT_FILE)} (${files.length} escudos)`,
	);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
