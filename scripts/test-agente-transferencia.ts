// Datos para transferir: se entregan en el chat (caso real del 29 dic 2026). Datos inventados. Ejecutar: npx tsx scripts/test-agente-transferencia.ts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { conDatosBancarios, datosBancarios, pideDatosTransferencia as pide } from "../src/lib/agente/transferencia";
import { responderCursoInstagram } from "../src/lib/agente/curso-instagram";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";

const RESP = "Para reservar un trabajo químico se abona $15.000 por transferencia:\n\n• EMPRESA DEMO SPA\n• RUT: 11.111.111-1\n• Banco: Banco Demo\n• Tipo de cuenta: Cuenta Vista\n• N.º de cuenta: 1000000001\n• Correo: demo@ejemplo.cl\n\nTu hora se toma una vez que envíes el comprobante.";
const personalizadas = [{ id: "a", claves: ["visos"], respuesta: "Sí, hacemos visos." }, { id: "b", claves: ["reservar visos"], respuesta: RESP }];

async function main() {
  const SI = ["Cuales son los datos para transferir?", "cuáles son los datos de transferencia", "me envías los datos para la transferencia porfa", "Datos para transferir", "datos bancarios", "pásame los datos de la cuenta", "a qué cuenta transfiero", "donde transfiero el abono?", "como transfiero?", "a donde deposito", "numero de cuenta porfa", "me das el número de cuenta?", "cual es la cuenta para transferir", "quiero transferir", "puedo transferir el abono?", "prefiero transferir", "datos pa trasferir", "k cuenta es para transferir", "rut de la empresa para transferir", "datos para pagar el curso", "Me mandan los datos para hacer el abono", "tienen cuenta rut?"];
  for (const t of SI) assert.ok(pide(t), `debe dar los datos: ${t}`);
  for (const t of ["transferencia", "Transferir", "datos porfa"]) { assert.ok(pide(t, true), t); assert.ok(!pide(t), t); }
  for (const t of ["ya transferí el abono", "les transferí por error, me lo devuelven?", "te mando el comprobante de la transferencia", "aceptan transferencia?", "formas de pago", "cuanto es el abono?", "quiero una hora para mañana", "quiero cambiar mis datos", "el abono es reembolsable?", "me das información del curso?", "se puede pagar con transferencia o tarjeta?", "mi correo es demo@ejemplo.cl"]) assert.ok(!pide(t, true), `no son los datos: ${t}`);

  const banco = datosBancarios({ personalizadas })!;
  assert.equal(banco, "• Nombre: EMPRESA DEMO SPA\n• RUT: 11.111.111-1\n• Banco: Banco Demo\n• Tipo de cuenta: Cuenta Vista\n• N.º de cuenta: 1000000001\n• Correo: demo@ejemplo.cl");
  assert.equal(datosBancarios({ personalizadas: [personalizadas[0]] }), null); assert.equal(datosBancarios(null), null);
  assert.match(conDatosBancarios("Hazlo en la página (botón «Transfiere el abono»).", banco), /1000000001/); assert.equal(conDatosBancarios("Son $390.000.", banco), "Son $390.000.");

  let r = await responderCursoInstagram("Cuales son los datos para transferir?", async () => { throw new Error("no debe usar IA"); }, banco); assert.match(r.texto, /100\.000[\s\S]*1000000001[\s\S]*comprobante/);
  r = await responderCursoInstagram("quiero inscribirme", async () => null, banco); assert.match(r.texto, /estudiolevels\.cl\/cursos[\s\S]*1000000001/); assert.doesNotMatch(r.texto, /en la misma página/);

  const armar = (o: { propias?: any; historia?: string[]; ia?: string }) => {
    const sent: string[] = [], listas: string[] = [], consultas: string[] = [], historia = [...(o.historia ?? [])]; let n = 0;
    const deps: any = {
      ahora: () => Date.UTC(2026, 11, 29, 15), conMenu: true,
      repo: { negocio: async () => ({ tenantId: "T", phoneNumberId: "1001", enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {}, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referencia: async () => null, referenciaAlternativa: async () => null },
      accion: async () => ({ motivo: "sin_cita" }), responder: async (_n: any, _p: any, t: string) => { sent.push(t); }, avisarAdministrador: async () => {}, responderLista: async (_n: any, _p: any, l: any) => { (l.cuerpo.includes("¿") ? listas : sent).push(l.cuerpo); return { estado: "aceptado" }; },
      datosDelNegocio: async () => ({ negocio: { nombre: "L", direccion: null, telefono: null, linkReserva: "https://www.re-booking.cl/estudiolevels" }, sucursales: [], horario: [], servicios: [], profesionales: [{ id: "p", nombre: "Javier" }], personalizadas: o.propias === undefined ? personalizadas : o.propias }),
      mensajesDelCliente: async () => historia, registrarChat: async (x: any) => { if (x.direccion === "entrante") historia.push(x.texto); }, ia: async () => o.ia ?? null, consultas: { abrir: async (_n: any, _c: any, _p: any, t: string) => { consultas.push(t); return true; } },
    };
    const h = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps });
    const di = async (t: string) => { const b = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `m.${++n}`, from: "56911112222", timestamp: "1", type: "text", text: { body: t } }] } }] }] });
      const k = sent.length; await h.POST(new Request("https://t.invalid/w", { method: "POST", body: b, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(b).digest("hex")}` } })); return sent.slice(k).join("\n"); };
    return { di, sent, listas, consultas };
  };
  const c = armar({ historia: ["info del curso"], ia: "Transfiere desde la página (botón «Transfiere el abono»)." });
  const x = await c.di("Cuales son los datos para transferir?");
  assert.match(x, /abono del curso\* \(\*\$100\.000\*\)[\s\S]*RUT: 11\.111\.111-1[\s\S]*1000000001/); assert.doesNotMatch(x, /https?:/); assert.deepEqual([c.sent.length, c.listas, c.consultas], [1, [], []], "un solo mensaje, sin lista ni aviso");
  assert.match(await c.di("y mi hermano igual puede hacer eso si vive lejos?"), /1000000001/, "si la IA manda a la página, van los datos");
  const f = armar({}); const y = await f.di("me das el número de cuenta para transferir?"); assert.match(y, /1000000001/); assert.doesNotMatch(y, /100\.000|curso/);
  const s = armar({ propias: null, historia: ["info del curso"] }); assert.doesNotMatch(await s.di("Cuales son los datos para transferir?"), /1000000001/); assert.equal(s.sent.length > 0, true);
  console.log("agente transferencia: OK");
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
