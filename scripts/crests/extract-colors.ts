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
	aldosivi: ["#eec709", "#048a40"], // amarillo y verde; sin la sombra marron
	"argentinos-juniors": ["#ffffff", "#1260a5"], // blanco, azul y rojo; el blanco ocupa mas area que el azul y que el rojo
	"atletico-tucuman": ["#ffffff", "#61bbf0"], // blanco y celeste; el blanco ocupa mas area (sin el dorado del borde)
	banfield: ["#01a162", "#ffffff"], // verde y blanco
	"barracas-central": ["#e40c19", "#ffffff"], // rojo y blanco; sin rosa de antialiasing
	belgrano: ["#ffffff", "#16c2f2"], // blanco y celeste; el aro y el fondo blancos pesan mas que el celeste
	"boca-juniors": ["#07458c", "#f9b919"], // azul y amarillo; sin el oliva del antialiasing
	"central-cordoba-sde": ["#ffffff", "#000000"], // blanco y negro; el blanco gana por poco
	"deportivo-riestra": ["#ffffff", "#000000"], // blanco y negro; el blanco ocupa dos tercios
	"estudiantes-de-la-plata": ["#ed1e27", "#ffffff"], // rojo y blanco; sin dorado de la estrella
	"estudiantes-rio-cuarto": ["#038dd5", "#ffffff"], // azul y blanco; sin grises
	"gimnasia-la-plata": ["#ffffff", "#121a62"], // blanco y azul marino; el laurel verde es detalle
	"gimnasia-mendoza": ["#ffffff", "#000000"], // blanco y negro; el blanco ocupa dos tercios
	huracan: ["#ffffff", "#ff0606"], // blanco y rojo; el blanco gana al rojo del globo
	independiente: ["#ed1c24", "#ffffff"], // rojo del escudo y blanco
	"independiente-rivadavia": ["#2a1b72", "#ffffff"], // azul oscuro y blanco
	instituto: ["#ffffff", "#e42233"], // blanco y rojo; el blanco ocupa mas area
	lanus: ["#9e2a56", "#ffffff"], // granate del escudo (#9e2a56 medido) y blanco
	"newells-old-boys": ["#c8151a", "#000000"], // rojo y negro
	platense: ["#ffffff", "#5e3a1a"], // blanco y marron (#5e3a1a medido)
	"racing-club": ["#0ca5e2", "#ffffff"], // celeste y blanco
	"river-plate": ["#ffffff", "#de021e"], // blanco y rojo; el blanco ocupa el doble del rojo (la banda)
	"rosario-central": ["#0b5084", "#f4e044"], // azul y amarillo; sin el verde del laurel
	"sarmiento-junin": ["#02834a", "#ffffff"], // verde y blanco
	talleres: ["#3e3282", "#ffffff"], // azul violaceo del escudo (#3e3282 medido) y blanco
	tigre: ["#00468f", "#ff0928"], // azul y rojo; sin el rosa de antialiasing que el HD agrega como 3er color
	union: ["#fa0b14", "#ffffff"], // rojo y blanco
	"velez-sarsfield": ["#ffffff", "#263e8e"], // blanco y azul (#263e8e medido)
	// Clubes no argentinos de la Copa Libertadores (2026-12-06): hex medidos en el
	// HD y corregidos a mano donde el algoritmo da grises o descarta el blanco/negro.
	"2-de-mayo": ["#1e3580", "#ffffff"], // azul y blanco
	"alianza-lima": ["#0b2545", "#ffffff"], // azul marino y blanco
	"always-ready": ["#ea2028", "#ffffff"], // rojo y blanco
	"atletico-junior": ["#313494", "#ee3026"], // azul y rojo
	bahia: ["#04327f", "#d81203"], // azul y rojo
	"barcelona-sc": ["#f4e004", "#f90e19"], // amarillo y rojo
	bolivar: ["#90d9f8", "#015499"], // celeste y azul
	botafogo: ["#000000", "#ffffff"], // negro y blanco; el algoritmo da grises
	carabobo: ["#632c29", "#f4c403"], // granate y amarillo
	"cerro-porteno": ["#023f89", "#f70515"], // azul y rojo
	"coquimbo-unido": ["#fae701", "#000000"], // amarillo y negro
	corinthians: ["#ffffff", "#000000"], // blanco y negro; el escudo es blanco con negro y rojo
	cruzeiro: ["#0468ad", "#ffffff"], // azul y blanco
	"cusco-fc": ["#be9b5e", "#473d2a"], // dorado y marron
	"deportes-tolima": ["#8d0315", "#eaa636"], // vinotinto y dorado
	"deportivo-la-guaira": ["#201a59", "#ee7523"], // azul oscuro y naranja
	"deportivo-tachira": ["#e6cb01", "#000000"], // amarillo y negro
	flamengo: ["#c3281e", "#000000"], // rojo y negro
	fluminense: ["#9f022d", "#026941"], // grana y verde
	guarani: ["#eddc04", "#000000"], // amarillo y negro
	huachipato: ["#0174bb", "#f1d114"], // azul y amarillo
	"independiente-del-valle": ["#000000", "#ffffff"], // negro y blanco; el algoritmo da grises
	"independiente-medellin": ["#1a2d4e", "#cc2231"], // azul marino y rojo
	"independiente-santa-fe": ["#c33a3e", "#ffffff"], // rojo y blanco
	juventud: ["#1a5493", "#ffffff"], // azul y blanco
	libertad: ["#000000", "#ffffff"], // negro y blanco; el algoritmo da grises
	"liga-de-quito": ["#382f63", "#a22f28"], // azul oscuro y rojo
	"liverpool-uruguay": ["#1c3a8d", "#262323"], // azul y negro
	mirassol: ["#f6e919", "#086c30"], // amarillo y verde
	"nacional-potosi": ["#cc0102", "#ffffff"], // rojo y blanco
	"nacional-uruguay": ["#002f80", "#be0e31"], // azul y rojo
	palmeiras: ["#026538", "#ffffff"], // verde y blanco
	penarol: ["#faca01", "#000000"], // amarillo y negro
	"sporting-cristal": ["#55c7ed", "#ffffff"], // celeste y blanco
	"the-strongest": ["#edc204", "#000000"], // amarillo y negro
	"ucv-fc": ["#eccd03", "#012654"], // amarillo y azul marino
	"universidad-catolica-chile": ["#1655a7", "#ffffff"], // azul y blanco
	"universidad-catolica-quito": ["#3799cc", "#ffffff"], // celeste y blanco
	universitario: ["#8c1619", "#ffffff"], // granate y blanco
};

/**
 * Patron de bandas de la camiseta de los clubes de la Copa Libertadores (dato
 * manual, de la camiseta titular conocida; A REVISAR a ojo antes de publicar la
 * competencia). Solo se usa cuando colors.json aun no tiene un patron para el
 * slug: despues se conserva lo guardado, que es lo que se edita a mano.
 */
export const LIBERTADORES_PATTERNS: Record<string, string> = {
	"2-de-mayo": "vertical",
	"alianza-lima": "vertical",
	"always-ready": "sash",
	"atletico-junior": "vertical",
	bahia: "horizontal",
	"barcelona-sc": "solid",
	bolivar: "solid",
	botafogo: "vertical",
	carabobo: "solid",
	"cerro-porteno": "vertical",
	"coquimbo-unido": "solid",
	corinthians: "solid",
	cruzeiro: "solid",
	"cusco-fc": "solid",
	"deportes-tolima": "solid",
	"deportivo-la-guaira": "solid",
	"deportivo-tachira": "horizontal",
	flamengo: "horizontal",
	fluminense: "vertical",
	guarani: "vertical",
	huachipato: "vertical",
	"independiente-del-valle": "solid",
	"independiente-medellin": "solid",
	"independiente-santa-fe": "solid",
	juventud: "solid",
	libertad: "solid",
	"liga-de-quito": "solid",
	"liverpool-uruguay": "vertical",
	mirassol: "solid",
	"nacional-potosi": "solid",
	"nacional-uruguay": "solid",
	"o-higgins": "solid",
	palmeiras: "solid",
	penarol: "vertical",
	"sporting-cristal": "solid",
	"the-strongest": "horizontal",
	"ucv-fc": "solid",
	"universidad-catolica-chile": "solid",
	"universidad-catolica-quito": "solid",
	universitario: "solid",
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
			pattern: previous[slug]?.pattern ?? LIBERTADORES_PATTERNS[slug],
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
