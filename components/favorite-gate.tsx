import { favoriteGateScript } from "@/lib/ui/home-banners";

/**
 * Script inline (antes de los banners) que quita `data-fav` de <html> si el
 * favorito NO figura en las tablas de esta competencia: el script del <head> lo
 * deja para todo favorito (no sabe que competencia se muestra) y el CSS reserva
 * el lugar de la carta. Sin esto, el inicio de una copa en la que el favorito no
 * juega reservaria un hueco hasta hidratar y despues saltaria. El tema de colores
 * (`data-team-theme`) no se toca: el favorito sigue vistiendo el sitio.
 * Contenido fijo del servidor (slugs validados), no del usuario.
 */
export function FavoriteGate({ slugs }: { slugs: readonly string[] }) {
	return (
		<script
			// biome-ignore lint/security/noDangerouslySetInnerHtml: script generado por favoriteGateScript con slugs validados
			dangerouslySetInnerHTML={{ __html: favoriteGateScript(slugs) }}
		/>
	);
}
