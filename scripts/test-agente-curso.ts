// Modo curso: quien pregunta por el curso no es llevado a agendar horas. Sin red, base ni llaves.
import assert from "node:assert/strict";
import { negocioConArchivos } from "../src/lib/agente/archivos";
import { senalCurso, enConversacionDeCurso, quiereInscribirse, contextoDelCurso } from "../src/lib/agente/curso";

for (const t of ["info del curso", "Quiero información", "hola info", "2", "mi hijo tiene 12 años, puede aprender?", "cuanto vale el curso", "que dias son las clases", "quiero reservar mi cupo en el curso", "enseñan visos?", "como me inscribo"]) assert.equal(senalCurso(t), "curso", t);
for (const t of ["quiero agendar una hora", "tienen hora hoy?", "quiero cortarme el pelo", "cuanto sale un corte", "a que hora es mi cita", "quiero rizos", "menú", "1", "voy atrasado"]) assert.equal(senalCurso(t), "barberia", t);
for (const t of ["hola", "cuanto vale?", "y los horarios?", "que dias son?", "puedo pagar con tarjeta de credito?", "se puede cancelar en efectivo?", "quedan cupos?", "a que hora empiezan?", "cuantas horas dura?", "tiene 13", "si", "gracias", "4"]) assert.equal(senalCurso(t), null, t);

// El enlace real que arma el agente termina en /whatsapp: con eso el modo curso no se activaba.
assert.equal(negocioConArchivos("https://www.re-booking.cl/estudiolevels/whatsapp"), true);
assert.equal(negocioConArchivos("https://www.re-booking.cl/b/estudiolevels"), true);
assert.equal(negocioConArchivos("https://www.re-booking.cl/otro/whatsapp"), false);
assert.equal(enConversacionDeCurso(["info del curso", "cuanto vale?", "y a que hora?", "hola", "puedo cancelar con debito?"]), true);
assert.equal(enConversacionDeCurso(["info del curso", "quiero agendar una hora", "mañana a las 5"]), false);
assert.equal(enConversacionDeCurso(["quiero una hora", "mañana a las 5"]), false);
assert.equal(enConversacionDeCurso(["tienen hora hoy", "y el curso cuanto sale", "que dias"]), true);
assert.equal(enConversacionDeCurso(["cuanto vale?"]), false);

assert.equal(quiereInscribirse("quiero inscribirme"), true);
assert.equal(quiereInscribirse("como puedo reservar mi cupo"), true);
assert.equal(quiereInscribirse("donde abono?"), true);
assert.equal(quiereInscribirse("cuanto vale"), false);

const c = contextoDelCurso("P: corte?\nR: $17.000\n\nP: ¿Cuánto cuesta el curso?\nR: $390.000\n\nP: ¿Horario?\nR: 10 a 20");
assert.ok(c.includes("390.000") && !c.includes("17.000") && !c.includes("10 a 20"));
console.log("OK curso: detecta el tema, se queda en él y solo sale si piden algo de la barbería.");

// Conversación completa por el webhook (sin red): se queda en el curso.
import { createHmac } from "node:crypto";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
(async () => {
  const enviados: string[] = [], historia: string[] = [], consultas: string[] = []; let horas = 0, n = 0, respondeIA: string | null = "RESPUESTA DEL CURSO";
  const datos: any = { negocio: { nombre: "Estudio Levels", direccion: null, telefono: null, linkReserva: "https://www.re-booking.cl/estudiolevels" }, horario: [], servicios: [], profesionales: [{ id: "p1", nombre: "Javier" }] };
  const deps: any = {
    ahora: () => Date.UTC(2026, 11, 1, 15), conMenu: true, conCta: true,
    repo: { negocio: async (id: string) => ({ tenantId: "T1", phoneNumberId: id, enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {}, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referencia: async () => null, referenciaAlternativa: async () => null },
    accion: async () => ({ motivo: "no_encontrada" }), responder: async (_n: any, _p: any, t: string) => { enviados.push(t); }, avisarAdministrador: async () => {},
    datosDelNegocio: async () => datos, horasLibres: async () => { horas++; return { slots: [], cerrado: true, fueraDeVentana: false }; },
    mensajesDelCliente: async () => historia, registrarChat: async (r: any) => { if (r.direccion === "entrante") historia.push(r.texto); },
    ia: async (_t: string, _x: string, _d: any, _c: string, o: any) => (o?.soloCurso ? respondeIA : "RESPUESTA BARBERIA"),
    consultas: { abrir: async (_n: any, _c: any, _p: any, t: string) => { consultas.push(t); return true; } },
  };
  const h = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps });
  const decir = async (texto: string) => {
    const b = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `in.${++n}`, from: "56911112222", type: "text", timestamp: "1", text: { body: texto } }] } }] }] });
    const antes = enviados.length;
    await h.POST(new Request("https://t.invalid/w", { method: "POST", body: b, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(b).digest("hex")}` } }));
    return enviados.slice(antes).join("\n");
  };
  assert.ok((await decir("info del curso")).includes("CURSO DE BARBERÍA INICIAL"));
  for (const t of ["cuanto vale?", "que dias y a que hora?", "mi hijo tiene 12, puede?", "puedo cancelar con tarjeta?", "tienen cupo para enero?"]) assert.equal(await decir(t), "RESPUESTA DEL CURSO", t);
  assert.ok((await decir("hola")).includes("Sobre el curso"));
  await decir("quiero inscribirme"); assert.ok(consultas.some((c) => c.includes("quiere inscribirse")));
  respondeIA = null; await decir("hacen factura por el curso?"); assert.ok(consultas.some((c) => c.startsWith("CURSO:")));
  assert.equal(horas, 0, "nunca busca horas mientras se habla del curso");
  respondeIA = "RESPUESTA DEL CURSO";
  assert.notEqual(await decir("quiero agendar una hora para mañana"), "RESPUESTA DEL CURSO");
  assert.notEqual(await decir("y a las 5?"), "RESPUESTA DEL CURSO");
  console.log("OK curso (conversación completa).");
})().catch((e) => { console.error(e); process.exit(1); });

// Respuestas justas: en modo curso se redacta una respuesta corta (una sola llamada) en vez de pegar el bloque completo.
import { responderConIA } from "../src/lib/agente/ia-respuesta";
import { REGLA_CURSO } from "../src/lib/agente/curso";
(async () => {
  const ctx = "P: ¿Cuánto cuesta el curso?\nR: El curso cuesta $390.000. Abono de $100.000. Saldo $290.000.\n\nP: ¿Qué días son?\nR: Martes y miércoles.\n\nP: ¿Dónde es?\nR: En Estudio Levels.";
  const llamadas: string[] = [];
  const r = await responderConIA("el abono se descuenta del total?", { contexto: ctx, nombreNegocio: "Estudio Levels", guiada: true, redactar: true, reglaExtra: REGLA_CURSO }, { llamar: async (a) => { llamadas.push(a.sistema); return "Sí, el abono se descuenta. El saldo es de $290.000."; } });
  assert.equal(llamadas.length, 1); assert.ok(llamadas[0].includes("LO JUSTO Y NECESARIO")); assert.equal(r, "Sí, el abono se descuenta. El saldo es de $290.000.");
  console.log("OK curso: respuesta corta y directa (una sola llamada).");
})();

// El modo curso también ve estacionamiento, metro e Instagram, pero nunca datos bancarios ni trabajos químicos (datos de mentira).
{
  const c = "P: ¿Tienen estacionamiento?\nR: Al frente.\n\nP: ¿Hay metro cerca?\nR: Las Mercedes.\n\nP: ¿Cuál es el Instagram?\nR: @ejemplo\n\nP: ¿Cuánto cuesta el curso?\nR: $390.000\n\nP: ¿Cómo reservo un trabajo químico?\nR: Abono por transferencia, RUT 11.111.111-1, Cuenta Vista 0000000000\n\nP: ¿Cuánto cuesta un corte?\nR: $15.000";
  const o = contextoDelCurso(c);
  assert.ok(o.includes("estacionamiento") && o.includes("metro") && o.includes("Instagram") && o.includes("$390.000"));
  assert.ok(!o.includes("RUT") && !o.includes("0000000000") && !o.includes("corte"));
  console.log("OK curso: ve estacionamiento/metro/Instagram y no ve datos bancarios.");
}
