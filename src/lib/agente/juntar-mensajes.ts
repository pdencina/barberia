// La gente escribe en varios globos: "Hola" / "quiero hora" / "para hoy". Se espera un momento y se contesta todo junto, una sola vez.
// Las dos partes deciden mirando las mismas horas guardadas: el mensaje corto le cede el turno al siguiente, y el siguiente se lleva los anteriores.
import { esSiDeConfirmacion, clasificarRespuestaCliente } from "./respuesta-cliente";
import { esCierreConversacion, esSoloSaludo } from "./menu";

export interface FilaReciente { direccion: "entrante" | "saliente"; tipo: string; texto: string; created_at: string }
export const MARGEN_MS = 1000; // lo que tarda en guardarse el mensaje siguiente
const MAX_CORTO = 60;

/** Mensaje de conversación normal: no una confirmación, un "sí", una baja ni una opción del menú. */
const normal = (t: string) => clasificarRespuestaCliente(t) === "desconocido" && !esSiDeConfirmacion(t) && !/^\W*\d{1,2}\W*$/.test(t) && !/^\[/.test(t);
/** Cuánto se espera por si sigue escribiendo. 0 = se contesta de inmediato. */
export function esperaPara(t: string): number {
  if (t.trim().length > MAX_CORTO || !normal(t) || esCierreConversacion(t)) return 0;
  return esSoloSaludo(t) || !/\s/.test(t.trim()) ? 6000 : 3000;
}

/** `filas` de la más nueva a la más vieja, con el mensaje propio ya guardado. "ceder" = lo contesta el mensaje que viene después. */
export function juntar(filas: FilaReciente[], propio: string): "ceder" | string {
  const i = filas.findIndex((f) => f.direccion === "entrante" && f.texto === propio);
  if (i < 0 || !normal(propio)) return propio;
  const ms = (f: FilaReciente) => Date.parse(f.created_at);
  const cabe = (antes: FilaReciente, despues: FilaReciente) => antes.direccion === "entrante" && despues.direccion === "entrante" && antes.tipo === "texto" && despues.tipo === "texto"
    && normal(despues.texto) && ms(despues) - ms(antes) <= esperaPara(antes.texto);
  if (i > 0 && cabe(filas[i], filas[i - 1])) return "ceder";
  const partes = [propio];
  for (let k = i; k + 1 < filas.length && partes.length < 6 && cabe(filas[k + 1], filas[k]); k++) if (!partes.includes(filas[k + 1].texto)) partes.unshift(filas[k + 1].texto);
  return partes.join(" ");
}
