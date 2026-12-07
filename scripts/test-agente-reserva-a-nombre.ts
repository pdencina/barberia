// Issue #673: "tengo una reserva a nombre de ..." se derivaba al equipo sin datos (el paso de comprensión decidía "persona")
// aunque la agenda tenía la hora. Ahora se revisa la agenda primero. Datos sintéticos, sin red, base ni llaves.
// Uso: npx tsx scripts/test-agente-reserva-a-nombre.ts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { crearManejadoresWebhook, type DependenciasWebhook } from "../src/lib/agente/whatsapp-webhook";
import { preguntaPorSuCita, responderMiCita } from "../src/lib/agente/mi-cita";

let casos = 0;
const check = (nombre: string, ok: unknown) => { casos++; assert.ok(ok, nombre); };

const secret = "firma_sintetica", salt = "sal_sintetica", phone = "10000000001", now = Date.UTC(2026, 10, 25, 19, 45);
let serial = 0;
const payload = (texto: string) => ({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `in.${++serial}`, from: phone, type: "text", text: { body: texto } }] } }] }] });
const request = (p: unknown) => { const body = JSON.stringify(p); return new Request("https://test.invalid/webhook", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}` } }); };

const CITA = { nombre: "Cliente Prueba", codigo: "AB2C3", citas: [{ profesional: "Profesional Uno", fecha: "2026-11-27", hora: "10:30", servicio: "Corte" }] };

function armar(conCita: boolean) {
  const sent: string[] = [], abiertas: string[] = [], comprensiones: string[] = [];
  const deps: DependenciasWebhook = {
    ahora: () => now,
    repo: {
      negocio: async (id) => (id === "1001" ? { tenantId: "tenantA", phoneNumberId: id, enabled: true } : null),
      admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {},
      baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true,
      referenciaAlternativa: async () => null, referencia: async () => null,
    },
    accion: async () => ({ motivo: "ok" }),
    responder: async (_n, _p, t) => { sent.push(t); }, avisarAdministrador: async () => {},
  };
  const d = deps as any;
  d.datosDelNegocio = async () => null; // en producción siempre está; sin datos del negocio no corre este tramo
  // El paso de comprensión simula la falla: lo manda a una persona.
  d.comprender = async (_n: any, _h: string, t: string) => { comprensiones.push(t); return { tipo: "persona", resumen: "Pregunta por una reserva" }; };
  d.buscarCitas = async (_t: string, id: any) => (conCita && "telefono" in id ? CITA : null);
  d.consultas = { abrir: async (_n: any, _h: string, _tel: string, pregunta: string) => { abiertas.push(pregunta); return true; }, operaciones: () => ({}) };
  const h = crearManejadoresWebhook({ secretoFirma: secret, tokenVerificacion: "v", salHashes: salt, crearDependencias: () => deps });
  return { sent, abiertas, comprensiones, enviar: (t: string) => h.POST(request(payload(t))) };
}

async function main() {
  // 1) Reconocer la consulta por una reserva existente "a nombre de".
  for (const t of ["Hola, tengo una reserva a nombre de Agustín Ramírez", "quería consultar por una reserva a nombre de Agustín Ramírez", "Hay una hora agendada a nombre de Agustín?", "Buenas, a nombre de Agustín Ramírez tengo una hora", "tengo hora al nombre de Agustín Ramírez"])
    check(`reconoce: ${t}`, preguntaPorSuCita(t));
  // Cancelar/cambiar sigue su propio flujo; buscar horas libres no es su reserva.
  for (const t of ["quiero cancelar mi reserva a nombre de Agustín", "necesito cambiar la hora a nombre de Agustín", "quiero saber si nicolas tiene hora", "a nombre de quién está el local?"])
    check(`no la toma: ${t}`, !preguntaPorSuCita(t));

  // 2) Con su número en la agenda: responde con la hora que consta.
  const r = await responderMiCita("tengo una reserva a nombre de Agustín Ramírez", "2026-11-25", async (id) => ("telefono" in id ? CITA : null), phone);
  check("responde con la hora de la agenda", !!r && r.texto.includes("Profesional Uno") && r.texto.includes("AB2C3"));

  // 3) Webhook completo: no se deriva sin datos; se revisa la agenda antes.
  const a = armar(true);
  await a.enviar("Hola, tengo una reserva a nombre de Agustín Ramírez");
  check("webhook: no pasa por el paso que deriva", a.comprensiones.length === 0);
  check("webhook: no abre consulta al equipo", a.abiertas.length === 0);
  check("webhook: responde con la hora agendada", a.sent.length === 1 && a.sent[0].includes("Profesional Uno") && !a.sent[0].includes("Déjame confirmarlo"));

  // 4) Sin hora con su número: pide correo o código (dato para buscarla), sin derivar a ciegas.
  const b = armar(false);
  await b.enviar("Hola, tengo una reserva a nombre de Agustín Ramírez");
  check("webhook sin cita: no deriva", b.comprensiones.length === 0 && b.abiertas.length === 0);
  check("webhook sin cita: pide correo o código", b.sent.length === 1 && /correo/.test(b.sent[0]) && /código de reserva/.test(b.sent[0]));

  // 5) Otras consultas siguen pasando por la comprensión como antes.
  const c = armar(true);
  await c.enviar("Tuve un problema con el pago de la semana pasada y quiero hablar con alguien");
  check("otras consultas siguen pasando por la comprensión", c.comprensiones.length === 1);

  console.log(`OK reserva a nombre (issue #673): ${casos} casos`);
}
main().catch((e) => { console.error(e); process.exit(1); });
