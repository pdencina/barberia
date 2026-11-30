// Qué parte de una conversación se le muestra a «Revisar con IA»: el último intercambio real con el cliente.
import { MARCA_CERRADO } from "./resumen";

export interface MensajeHilo { direccion: string; texto: string; created_at: string }

/** `mensajes` en cualquier orden. Las 24 h anteriores al último mensaje del cliente (y lo que vino después), sin las marcas de «Cerrar caso».
 *  Vacío si el cliente nunca escribió. `cerrado` = se cerró el caso después de lo último que dijo. */
export function hiloARevisar<T extends MensajeHilo>(mensajes: T[]): { mensajes: T[]; ultimoCliente: string | null; cerrado: boolean } {
  const orden = [...mensajes].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const reales = orden.filter((m) => m.texto !== MARCA_CERRADO);
  const ultimo = [...reales].reverse().find((m) => m.direccion === "entrante");
  if (!ultimo) return { mensajes: [], ultimoCliente: null, cerrado: false };
  const desde = Date.parse(ultimo.created_at) - 24 * 3600000;
  return { mensajes: reales.filter((m) => Date.parse(m.created_at) >= desde).slice(-60), ultimoCliente: ultimo.created_at, cerrado: orden.some((m) => m.texto === MARCA_CERRADO && m.created_at > ultimo.created_at) };
}
