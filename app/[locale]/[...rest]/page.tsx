import { notFound } from "next/navigation";

/** Cualquier ruta desconocida dentro del idioma cae en el 404 traducido. */
export default function CatchAll() {
	notFound();
}
