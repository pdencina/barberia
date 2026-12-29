// Lo que la pantalla de Mensajes necesita para sentirse inmediata: no redibujar lo que no cambió y mostrar el mensaje apenas se envía. Puro, sin red.
const iguales = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Devuelve la lista nueva reutilizando los objetos que no cambiaron (así React no los vuelve a dibujar). Si nada cambió, devuelve la misma lista. */
export function conservar<T>(antes: readonly T[] | null, ahora: T[], clave: (x: T) => string): T[] {
  if (!antes) return ahora;
  const previos = new Map(antes.map((x) => [clave(x), x]));
  let cambio = antes.length !== ahora.length;
  const l = ahora.map((x, i) => {
    const p = previos.get(clave(x)), r = p !== undefined && iguales(p, x) ? p : x;
    if (r !== antes[i]) cambio = true;
    return r;
  });
  return cambio ? l : (antes as T[]);
}

export interface MensajeVista { id: string; direccion: "entrante" | "saliente"; tipo: string; texto: string; created_at: string }
export interface Pendiente extends MensajeVista {
  contacto: string; estado: "enviando" | "enviado" | "falla"; error?: string;
  /** Hora (del servidor) del último mensaje que había al escribirlo: solo cuenta lo guardado después. */
  tras: string;
  /** Cuántos con el mismo texto salieron antes y todavía van en camino. */
  orden: number;
}
const MANUAL = "[manual] ";

export function nuevoPendiente(contacto: string, texto: string, mensajes: readonly MensajeVista[], pendientes: readonly Pendiente[], ahora = Date.now()): Pendiente {
  const t = MANUAL + texto.trim();
  return { id: `tmp-${ahora}-${Math.random().toString(36).slice(2, 8)}`, contacto, direccion: "saliente", tipo: "texto", texto: t, created_at: new Date(ahora).toISOString(), estado: "enviando",
    tras: mensajes[mensajes.length - 1]?.created_at ?? "", orden: pendientes.filter((p) => p.contacto === contacto && p.texto === t && p.estado === "enviando" && !yaLlego(p, mensajes)).length };
}
/** ¿El servidor ya lo tiene guardado? Si el envío ya fue confirmado basta con verlo; si no, se respeta el orden de los repetidos. */
export function yaLlego(p: Pendiente, mensajes: readonly MensajeVista[]): boolean {
  const n = mensajes.filter((m) => m.direccion === "saliente" && m.texto === p.texto && m.created_at > p.tras).length;
  return p.estado === "falla" ? false : n > (p.estado === "enviado" ? 0 : p.orden);
}
/** Los mensajes guardados y, al final, los que todavía van en camino. Uno que ya llegó no sale dos veces. */
export function conPendientes(mensajes: readonly MensajeVista[], pendientes: readonly Pendiente[], contacto: string): (MensajeVista | Pendiente)[] {
  const van = pendientes.filter((p) => p.contacto === contacto && !yaLlego(p, mensajes));
  return van.length ? [...mensajes, ...van] : (mensajes as MensajeVista[]);
}
/** ¿Está mirando el final de la conversación? Solo entonces un mensaje nuevo baja la vista. */
export const alFinal = (e: { scrollTop: number; scrollHeight: number; clientHeight: number }, margen = 90) => e.scrollHeight - e.scrollTop - e.clientHeight <= margen;
