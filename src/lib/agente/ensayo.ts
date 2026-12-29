// Ensayo del agente: la misma conversación que tendría un cliente por WhatsApp, con los datos y las horas reales del negocio, sin enviar mensajes, sin guardar nada y sin tocar la agenda.
// Usa el motor real (whatsapp-webhook.ts) con dependencias de mentira. No gasta IA: lo que iría a la IA se avisa.
import { createHmac, randomBytes } from "node:crypto";
import { crearManejadoresWebhook, type DependenciasWebhook } from "./whatsapp-webhook";
import type { DatosFaq } from "./faq-fija";
import type { EstadoChat } from "./reserva-chat";

/** Memoria del ensayo: viaja en el navegador. Solo sirve aquí, así que cambiarla no afecta a nadie. */
export interface MemoriaEnsayo { estado: EstadoChat | null; historia: string[]; ultimo: string | null }
export const MEMORIA_VACIA: MemoriaEnsayo = { estado: null, historia: [], ultimo: null };
export interface RespuestaEnsayo { mensajes: { texto: string; opciones: { id: string; titulo: string }[] }[]; avisaEquipo: boolean; reservo: boolean; memoria: MemoriaEnsayo }
export type EntradaEnsayo = { texto: string } | { boton: string };

export function leerMemoria(v: unknown): MemoriaEnsayo {
  const m = v as any; if (!m || typeof m !== "object") return { ...MEMORIA_VACIA, historia: [] };
  const estado = m.estado && ["oferta", "datos"].includes(m.estado.etapa) && m.estado.datos && typeof m.estado.datos === "object" ? (m.estado as EstadoChat) : null;
  return { estado, historia: Array.isArray(m.historia) ? m.historia.filter((x: unknown) => typeof x === "string").slice(-12).map((x: string) => x.slice(0, 300)) : [], ultimo: typeof m.ultimo === "string" ? m.ultimo.slice(0, 2000) : null };
}

export async function ensayar(entrada: EntradaEnsayo, memoria: MemoriaEnsayo, a: { datos: DatosFaq | null; horasLibres: NonNullable<DependenciasWebhook["horasLibres"]>; ahora?: () => number }): Promise<RespuestaEnsayo> {
  const r: RespuestaEnsayo = { mensajes: [], avisaEquipo: false, reservo: false, memoria: { ...memoria, historia: [...memoria.historia] } }, m = r.memoria;
  const nada = async () => {}, no = async () => null, secreto = randomBytes(16).toString("hex");
  const deps: DependenciasWebhook = {
    ahora: a.ahora ?? Date.now, conMenu: true, conCta: true, derivarAlTelefono: true,
    repo: { negocio: async () => ({ tenantId: "ensayo", phoneNumberId: "1001", enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: nada, baja: async () => false, guardarBaja: nada, reclamarAviso: async () => true, referencia: no, referenciaAlternativa: no },
    accion: async () => ({ ok: false, motivo: "no_encontrada" }) as any, avisarAdministrador: async () => { r.avisaEquipo = true; },
    responder: async (_n, _p, texto) => { r.mensajes.push({ texto, opciones: [] }); },
    responderLista: async (_n, _p, l) => { r.mensajes.push({ texto: l.cuerpo, opciones: l.filas.map((f) => ({ id: f.id, titulo: f.title })) }); return { estado: "aceptado" }; },
    registrarChat: async (x) => { if (x.direccion === "entrante") m.historia = [...m.historia, x.texto].slice(-12); else m.ultimo = x.texto; },
    ultimoMensajeAgente: async () => m.ultimo, mensajesDelCliente: async () => m.historia, datosDelNegocio: async () => a.datos, horasLibres: a.horasLibres,
    buscarCitas: no, cancelarChat: () => ({ citas: async () => [], cancelar: async () => false }),
    consultas: { operaciones: () => { throw new Error("ensayo"); }, abrir: async () => { r.avisaEquipo = true; return true; } },
    chat: { leerEstado: async () => m.estado, guardarEstado: async (_t, _c, e) => { m.estado = e; }, borrarEstado: async () => { m.estado = null; }, reservasFuturas: async () => 0, contar: nada, crearReserva: async () => { r.reservo = true; return { ok: true, citaId: "ensayo", codigo: null }; } },
  };
  const mensaje = "boton" in entrada ? { type: "interactive", interactive: { type: "list_reply", list_reply: { id: entrada.boton, title: "opción" } } } : { type: "text", text: { body: entrada.texto } };
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: "ensayo.1", from: "56900000000", ...mensaje }] } }] }] });
  await crearManejadoresWebhook({ secretoFirma: secreto, salHashes: secreto, crearDependencias: () => deps }).POST(new Request("https://ensayo.invalid/", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", secreto).update(body).digest("hex")}` } }));
  return r;
}
