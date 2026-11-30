// Aprender por WhatsApp: el agente le hace al dueño una pregunta a la vez; nada se guarda sin que toque «Guardar».
import { normalizar } from "./faq-fija";
import { clavesValidas, type PreguntaAprender } from "./aprender";
import { ORDEN_SABER_CHAT } from "./consultas";

export interface ItemAprender { numero: number; tema: string; ejemplo: string | null; pregunta: string; respuesta: string | null; claves: string[] }
export interface OperacionesAprender {
  /** Preguntas nuevas sacadas de las conversaciones recientes. null = la IA no estuvo disponible. */
  generar: () => Promise<PreguntaAprender[] | null>;
  /** En orden. */
  pendientes: () => Promise<ItemAprender[]>;
  crear: (p: PreguntaAprender[]) => Promise<boolean>;
  responder: (numero: number, respuesta: string, claves: string[]) => Promise<void>;
  /** Frases con que se activará una respuesta, a partir de lo que preguntó el cliente. */
  clavesPara: (item: ItemAprender, respuesta: string) => Promise<string[]>;
  guardarSaber: (a: { titulo: string; claves: string[]; respuesta: string; orden: number }) => Promise<boolean>;
  borrar: (numero: number) => Promise<void>;
}
export { ORDEN_SABER_CHAT };

const BOTON = /^ap_(guardar|saltar)_(\d{1,9})$/;
export const esBotonDeAprender = (id: string) => BOTON.test(id);
const PREGUNTA = "🎓 Para aprender #", REVISA = "📝 Aprendizaje #";

export function textoPregunta(i: ItemAprender, quedan: number): string {
  const base = `${PREGUNTA}${i.numero}${quedan > 1 ? ` (quedan ${quedan})` : ""}\n${i.pregunta}${i.ejemplo ? `\n\nUn cliente escribió: «${i.ejemplo}»` : ""}`;
  return i.respuesta && i.claves.length
    ? `${base}\n\nPropongo responder:\n«${i.respuesta}»\n\nToca *Guardar*, o escribe *R: tu respuesta* para cambiarla.`
    : `${base}\n\nRespóndeme así: *R: tu respuesta* (tal como se lo dirías al cliente). O toca *Saltar*.`;
}
const textoRevisar = (i: ItemAprender) => `${REVISA}${i.numero}\nResponderé:\n«${i.respuesta}»\n\nCuando escriban: ${i.claves.map((c) => `«${c}»`).join(", ")}\n\nToca *Guardar*, o escribe *R: ...* para cambiarla.`;

export function botonesDeAprender(texto: string): { id: string; title: string }[] | null {
  // El mensaje puede empezar con la confirmación del anterior: los botones son del último bloque.
  const m = Array.from(texto.matchAll(/(🎓 Para aprender #|📝 Aprendizaje #)(\d+)/g)).pop();
  if (!m) return null;
  const conRespuesta = texto.slice(m.index).includes("*Guardar*");
  return [...(conRespuesta ? [{ id: `ap_guardar_${m[2]}`, title: "Guardar" }] : []), { id: `ap_saltar_${m[2]}`, title: "Saltar" }];
}

async function siguiente(ops: OperacionesAprender, antes: string): Promise<string> {
  const p = await ops.pendientes();
  return p.length ? `${antes}\n\n${textoPregunta(p[0], p.length)}` : `${antes}\n\nNo quedan preguntas. Cuando quieras otra ronda, escribe *aprender*.`;
}

/** null = el mensaje no es de aprendizaje (sigue el flujo normal). */
export async function manejarAprendizaje(texto: string, ops: OperacionesAprender): Promise<string | null> {
  const crudo = texto.trim(), t = normalizar(crudo).replace(/[!¡¿?.,]+/g, " ").replace(/\s+/g, " ").trim();
  const boton = BOTON.exec(crudo);
  if (/^(aprender|preguntame|hazme preguntas)$/.test(t)) {
    let p = await ops.pendientes();
    if (!p.length) {
      const nuevas = await ops.generar();
      if (!nuevas) return "No pude preparar las preguntas ahora. Intenta de nuevo en un rato.";
      if (!nuevas.length) return "No encontré nada nuevo que preguntarte en las conversaciones recientes 👍";
      if (!(await ops.crear(nuevas))) return "No pude guardar las preguntas. Falta aplicar la migración 190.";
      p = await ops.pendientes();
    }
    return p.length ? textoPregunta(p[0], p.length) : "No encontré nada nuevo que preguntarte.";
  }
  const respuesta = /^r(?:espuesta)?\s*:\s*([\s\S]+)$/i.exec(crudo);
  if (!boton && !respuesta && !/^(saltar|guardar)$/.test(t)) return null;
  const p = await ops.pendientes();
  const item = boton ? p.find((x) => x.numero === Number(boton[2])) : p[0];
  if (!item) return boton ? "Esa pregunta ya se resolvió." : null;
  if (respuesta) {
    const r = respuesta[1].trim();
    if (r.length < 5 || r.length > 700) return "La respuesta debe tener entre 5 y 700 caracteres.";
    const claves = clavesValidas([...(await ops.clavesPara(item, r)), ...item.claves, item.ejemplo ?? ""]);
    if (!claves.length) return "No logré sacar frases para reconocer esa pregunta. Guárdala desde la app, en «Aprender de las respuestas».";
    await ops.responder(item.numero, r, claves);
    return textoRevisar({ ...item, respuesta: r, claves });
  }
  const accion = boton ? boton[1] : t;
  if (accion === "saltar") { await ops.borrar(item.numero); return siguiente(ops, "Ok, la salté."); }
  if (!item.respuesta || !item.claves.length) return `Primero respóndeme: *R: tu respuesta*.\n\n${textoPregunta(item, p.length)}`;
  if (!(await ops.guardarSaber({ titulo: item.tema, claves: item.claves, respuesta: item.respuesta, orden: ORDEN_SABER_CHAT }))) return "No pude guardarla. Intenta de nuevo.";
  await ops.borrar(item.numero);
  return siguiente(ops, `✅ Aprendido: ${item.tema}.`);
}
