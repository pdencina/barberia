import { conservar } from "@/lib/agente/bandeja-vista";
import { cacheKey, readCache, writeCache } from "@/lib/swr-cache";
import type { Ficha, Msg } from "./comun";

export interface DatosHilo { mensajes: Msg[]; ficha: Ficha | null; respuestas: { titulo: string; respuesta: string }[] }
const URL_CHATS = "/api/agente/chats";
const enCamino = new Map<string, Promise<DatosHilo | null>>();
/** Clave propia de la persona y del negocio. Solo memoria: los chats nunca quedan escritos en el navegador. */
export const claveHilo = (base: string | null, contacto: string) => (base ? cacheKey(["hilo", base, contacto]) : null);
export const hiloGuardado = (base: string | null, contacto: string) => readCache<DatosHilo>(claveHilo(base, contacto), undefined, "memory");

/** Lee la conversación completa. Si ya se está pidiendo (por ejemplo, al posar el cursor), se aprovecha esa misma petición. */
export function pedirHilo(base: string | null, contacto: string): Promise<DatosHilo | null> {
  const id = `${base}|${contacto}`, ya = enCamino.get(id); if (ya) return ya;
  const p = (async () => {
    try {
      const r = await fetch(`${URL_CHATS}?contacto=${contacto}`, { cache: "no-store" }); if (!r.ok) return null;
      const j = await r.json(), d: DatosHilo = { mensajes: j.mensajes ?? [], ficha: j.ficha ?? null, respuestas: j.respuestas ?? [] };
      writeCache(claveHilo(base, contacto), d, "memory");
      return d;
    } catch { return null; } finally { enCamino.delete(id); }
  })();
  enCamino.set(id, p); return p;
}
/** Solo los mensajes, para refrescar la conversación abierta. null = sin cambios o sin conexión. */
export async function pedirMensajes(contacto: string, version: string): Promise<{ mensajes: Msg[]; version: string } | null> {
  try {
    const r = await fetch(`${URL_CHATS}?contacto=${contacto}&solo=1&v=${version}`, { cache: "no-store" }); if (!r.ok) return null;
    const j = await r.json(); return j.igual ? null : { mensajes: j.mensajes ?? [], version: j.version ?? "" };
  } catch { return null; }
}
/** Junta lo nuevo con lo que ya está en pantalla sin cambiar lo que sigue igual. */
export function unir(antes: DatosHilo | null, ahora: DatosHilo): DatosHilo {
  if (!antes) return ahora;
  const mensajes = conservar(antes.mensajes, ahora.mensajes, (m) => m.id), misma = JSON.stringify([antes.ficha, antes.respuestas]) === JSON.stringify([ahora.ficha, ahora.respuestas]);
  return misma ? (mensajes === antes.mensajes ? antes : { ...antes, mensajes }) : { ...ahora, mensajes };
}
