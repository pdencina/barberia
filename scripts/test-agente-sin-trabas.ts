// Que el agente no se trabe: casos que se cierran solos, mensajes seguidos contestados juntos y nunca dos veces lo mismo. Sin red, sin base y sin IA.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { casoResuelto, type CitaDelCaso } from "../src/lib/agente/caso-resuelto";
import { esperaPara, juntar, type FilaReciente } from "../src/lib/agente/juntar-mensajes";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
import { leerCerebro, usuarioCerebro, type EntradaCerebro } from "../src/lib/agente/cerebro";
import { esperaDe } from "../src/lib/agente/resumen";

const AHORA = Date.parse("2026-12-29T03:30:00Z");
const caso = (pregunta: string, creado = "2026-12-29T01:37:00Z", tipo = "pregunta") => ({ id: "1", contact_hash: "h", telefono: "56911112222", pregunta, tipo, created_at: creado });
const cita = (inicio: string, estado: string, creada = "2026-12-20T12:00:00Z", tocada = creada): CitaDelCaso => ({ inicio, estado, creada, tocada });

async function main() {
  // 1. Los casos reales del 27 y 28 de diciembre.
  assert.equal(casoResuelto(caso("Confirmo la de mañana a las 8 / La pedí con Nico mañana"), [cita("2026-12-29T08:00", "confirmed"), cita("2026-12-29T09:30", "cancelled")], AHORA), true, "ya estaba confirmada");
  assert.equal(casoResuelto(caso("Confirmo la de mañana a las 8"), [cita("2026-12-29T08:00", "scheduled")], AHORA), false, "aún sin confirmar");
  const cancela = caso("Hola, quiero q me canceles la cita del día jueves que había agendado / Alexis y era para el día jueves 31 a las 6:30 de la Mñana", "2026-12-28T17:20:00Z");
  assert.equal(casoResuelto(cancela, [cita("2026-12-31T06:30", "cancelled", "2026-12-20T12:00:00Z", "2026-12-28T18:00:00Z"), cita("2026-12-30T17:30", "scheduled")], AHORA), true, "ya se canceló");
  assert.equal(casoResuelto(cancela, [cita("2026-12-31T06:30", "scheduled")], AHORA), false, "sigue agendada");
  assert.equal(casoResuelto(cancela, [cita("2026-12-31T06:30", "cancelled", "2026-12-20T12:00:00Z", "2026-12-21T18:00:00Z")], AHORA), false, "esa cancelación es de antes de que escribiera");
  assert.equal(casoResuelto(caso("Quiero cortarme el pelo", "2026-12-27T16:35:00Z"), [cita("2026-12-27T19:00", "completed", "2026-12-27T16:50:00Z")], AHORA), true, "reservó después");
  assert.equal(casoResuelto(caso("Quiero cortarme el pelo", "2026-12-27T16:35:00Z"), [cita("2026-12-27T19:00", "scheduled", "2026-12-20T16:50:00Z")], AHORA), false, "esa hora ya la tenía");
  // Nunca solos: dinero, reclamos e imágenes; tampoco si además preguntó otra cosa.
  for (const p of ["Me cancelaron la hora y quiero la devolución", "Les transferí por error, quiero cancelar", "🚨 URGENTE, tiene un problema con su hora: nadie me abre"]) assert.equal(casoResuelto(caso(p), [cita("2026-12-29T08:00", "cancelled", undefined, "2026-12-29T02:00:00Z")], AHORA), false, p);
  assert.equal(casoResuelto(caso("📎 Imagen del cliente", undefined, "imagen"), [cita("2026-12-29T08:00", "confirmed")], AHORA), false);
  assert.equal(casoResuelto(caso("Confirmo mi hora de mañana / tienen estacionamiento?"), [cita("2026-12-29T08:00", "confirmed")], AHORA), false);
  assert.equal(casoResuelto(caso("¿Trabajan con canje?"), [cita("2026-12-29T08:00", "confirmed")], AHORA), false, "una pregunta sin contestar no se cierra");
  // "Está afuera" deja de esperar a las dos horas.
  assert.equal(casoResuelto(caso("🚨 URGENTE, el cliente Leo está afuera, ya le avisé que vamos de inmediato: estoy afuera", "2026-12-29T00:00:00Z"), [], AHORA), true);
  assert.equal(casoResuelto(caso("🚨 URGENTE, el cliente Leo está afuera, ya le avisé que vamos de inmediato: estoy afuera", "2026-12-29T03:20:00Z"), [], AHORA), false);

  // 2. Varios globos seguidos. Los dos mensajes deciden lo mismo mirando las mismas filas.
  const f = (seg: number, texto: string, direccion: "entrante" | "saliente" = "entrante", tipo = "texto"): FilaReciente => ({ direccion, tipo, texto, created_at: new Date(AHORA + seg * 1000).toISOString() });
  const filas = [f(6, "para hoy porfa"), f(3.5, "quiero hora"), f(0, "Hola")];
  assert.equal(juntar(filas, "Hola"), "ceder"); assert.equal(juntar(filas, "quiero hora"), "ceder"); assert.equal(juntar(filas, "para hoy porfa"), "Hola quiero hora para hoy porfa");
  assert.equal(juntar([f(9, "tienen hora?"), f(0, "Hola")], "Hola"), "Hola", "tardó mucho: cada uno por su lado"); assert.equal(juntar([f(9, "tienen hora?"), f(0, "Hola")], "tienen hora?"), "tienen hora?");
  assert.equal(juntar([f(4, "tienen hora?"), f(2, "¡Hola!", "saliente"), f(0, "Hola")], "tienen hora?"), "tienen hora?", "al anterior ya se le contestó");
  assert.equal(juntar([f(2, "confirmo mi cita"), f(0, "Hola")], "Hola"), "Hola", "una confirmación no se mezcla"); assert.equal(juntar([f(2, "confirmo mi cita"), f(0, "Hola")], "confirmo mi cita"), "confirmo mi cita");
  assert.equal(juntar([f(2, "[imagen:123456]", "entrante", "imagen"), f(0, "Hola")], "Hola"), "Hola");
  for (const t of ["Confirmo", "si", "dale gracias", "2", "4", "gracias", "baja", "Hola, quisiera saber si tienen para la venta polvo texturizador para el pelo"]) assert.equal(esperaPara(t), 0, `${t}: se contesta de inmediato`);
  assert.equal(esperaPara("Hola"), 6000); assert.equal(esperaPara("Consulta"), 6000); assert.equal(esperaPara("Tienen hora para hoy?"), 3000);

  // 3. En el webhook: una sola respuesta para los dos mensajes, y cada espera ocurre una vez.
  const armar = (o: { activo?: boolean; filas?: FilaReciente[]; estado?: any; ultimo?: string; admin?: boolean; rompe?: boolean }) => {
    const sent: string[] = [], pensados: string[] = [], esperas: number[] = [], fin: string[] = []; let n = 0;
    const deps: any = {
      ahora: () => AHORA, conMenu: true,
      repo: { negocio: async () => ({ tenantId: "T", phoneNumberId: "1001", enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async (_t: any, _k: any, s: string) => { fin.push(s); }, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referenciaAlternativa: async () => null, referencia: async () => null },
      accion: async () => ({ motivo: "sin_cita" }), responder: async (_n: any, _p: any, t: string) => { sent.push(t); }, avisarAdministrador: async () => {}, registrarChat: async () => {},
      datosDelNegocio: async () => ({ negocio: { nombre: "L", direccion: "Calle 1", telefono: null, linkReserva: null }, sucursales: [], horario: [], servicios: [], profesionales: [] }),
      juntar: { activo: async () => o.activo !== false, recientes: async () => { if (o.rompe) throw new Error("base"); return o.filas ?? []; }, esperar: async (ms: number) => { esperas.push(ms); } },
      ultimoMensajeAgente: async () => o.ultimo ?? null,
      chat: { leerEstado: async () => o.estado ?? null, guardarEstado: async () => {}, borrarEstado: async () => {}, reservasFuturas: async () => 0, crearReserva: async () => ({ ok: false }), contar: async () => {} },
      ...(o.admin ? { admin: { esAdmin: async () => true, operaciones: () => ({}), avisosVigentes: async () => [] } } : {}),
      cerebro: { activo: async () => o.activo !== false, pensar: async (_n: any, _h: any, _p: any, t: string) => { pensados.push(t); return { tipo: "responder", texto: `IA(${t})` }; } },
    };
    const hook = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps });
    const escribe = async (t: string) => { const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `m.${++n}`, from: "56911112222", timestamp: "1", type: "text", text: { body: t } }] } }] }] });
      await hook.POST(new Request("https://t.invalid/w", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(body).digest("hex")}` } })); };
    return { escribe, sent, pensados, esperas, fin };
  };
  const dos = [f(2, "mi hijo es inquieto, lo atienden igual"), f(0, "Consulta")];
  { const a = armar({ filas: dos }); await a.escribe("Consulta"); assert.deepEqual([a.sent, a.fin, a.esperas], [[], ["procesado"], [7000]], "el primero cede y queda terminado");
    await a.escribe("mi hijo es inquieto, lo atienden igual"); assert.deepEqual(a.pensados, ["Consulta mi hijo es inquieto, lo atienden igual"]); assert.equal(a.sent.length, 1, "una sola respuesta"); }
  for (const o of [{ activo: false }, { admin: true }, { estado: { etapa: "oferta", datos: { opciones: [] } } }, { rompe: true }]) { const a = armar({ filas: dos, ...o }); await a.escribe("Consulta"); assert.ok(a.sent.length >= 1, `siempre contesta: ${JSON.stringify(o)}`); }
  // 4. Si iba a repetir lo mismo que recién dijo, lo piensa de nuevo.
  { const b = armar({}); await b.escribe("cual es la direccion"); const igual = b.sent[0]; const a = armar({ ultimo: igual }); await a.escribe("cual es la direccion"); assert.equal(a.sent.length, 1); assert.match(a.sent[0], /^IA\(/); }

  // 5. La IA sabe lo que quedó pendiente con el equipo y avisa si ya lo contestó.
  const e: EntradaCerebro = { texto: "Bien, espero", contexto: "x", datos: null, hoy: "2026-12-28", hora: "21:04", citas: [], historial: [], preguntadas: 0, pendiente: "¿Trabajan con canje?" };
  assert.match(usuarioCerebro(e), /PENDIENTE CON EL EQUIPO: ¿Trabajan con canje\?/); assert.ok(!usuarioCerebro({ ...e, pendiente: null }).includes("PENDIENTE"));
  assert.deepEqual(leerCerebro('{"decision":"responder","texto":"¡Gracias por la paciencia!","resuelve_pendiente":true}', e), { tipo: "responder", texto: "¡Gracias por la paciencia!", resuelvePendiente: true });
  assert.deepEqual(leerCerebro('{"decision":"responder","texto":"¡Gracias!","resuelve_pendiente":true}', { ...e, pendiente: null }), { tipo: "responder", texto: "¡Gracias!" });
  // 6. Lo que lee el dueño en la lista.
  assert.deepEqual(esperaDe([], { pregunta: "🚨 URGENTE, avisa un atraso mayor al margen: llego en 30", desde: "z" }), { motivo: "Avisa un atraso mayor al margen: «llego en 30»", desde: "z", urgente: true });
  assert.equal(esperaDe([{ contact_hash: "h", direccion: "entrante", tipo: "imagen", texto: "[imagen:123456]", created_at: "a" }], undefined)?.motivo, "📎 Envió una imagen");
  console.log("agente sin trabas: OK");
}
main();
