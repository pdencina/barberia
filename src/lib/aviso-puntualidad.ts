// Aviso de puntualidad en las confirmaciones (Nico, 31 dic. 2026). Es regla de Estudio Levels: otros negocios no lo llevan.
import { negocioConArchivos } from "./agente/archivos";

export const AVISO_PUNTUALIDAD = "⏰ Por favor, idealmente llega 10 minutos antes. El atraso máximo permitido es de 10 minutos; pasado eso, queda a criterio del profesional y de la disponibilidad de la barbería.";
const FRASE_ANTERIOR = "Recomendamos llegar unos minutos antes.";
export const llevaAvisoPuntualidad = (linkReserva: string | null | undefined) => negocioConArchivos(linkReserva);
/** Confirmación ya escrita: cambia la recomendación genérica por el aviso, o lo agrega al final. */
export function conPuntualidad(texto: string, linkReserva: string | null | undefined): string {
  if (!llevaAvisoPuntualidad(linkReserva) || texto.includes(AVISO_PUNTUALIDAD)) return texto;
  return texto.includes(FRASE_ANTERIOR) ? texto.replace(`${FRASE_ANTERIOR} `, `${AVISO_PUNTUALIDAD}\n\n`) : `${texto}\n\n${AVISO_PUNTUALIDAD}`;
}
