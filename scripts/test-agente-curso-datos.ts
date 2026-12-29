// Curso de barbería: preguntas reales (sin datos de nadie), con y sin IA. Ejecutar: npx tsx scripts/test-agente-curso-datos.ts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
import { archivosPedidos } from "../src/lib/agente/archivos";
import { temasDelCurso, respuestaDelCurso, directaDelCurso, pideTodoElCurso, PAGINA_CURSO, MALLA_CURSO } from "../src/lib/agente/curso-datos";
import { responderCursoInstagram, resumenCursoInstagram } from "../src/lib/agente/curso-instagram";
import { textoPrivadoCurso } from "../src/lib/agente/instagram-comentarios";
import { PREGUNTAS_CURSO } from "./preguntas-curso-100";

const T = (t: string, ...c: string[]) => assert.deepEqual([...temasDelCurso(t)].sort(), c.sort(), `${t} → ${temasDelCurso(t)}`);
T("Malla", "malla"); T("Malla valor", "malla", "valor"); T("Malla Valor Formas de pago", "malla", "valor", "pago");
T("Buena nico necesito mas info precio formas de pago malla", "valor", "pago", "malla");
T("Cuantos cupos quedan", "cupos"); T("hola, quedan cupos para el curso de barbería?", "cupos");
T("cuánto cuesta el curso de barbería y cómo reservo mi cupo", "valor", "inscribir");
T("cuándo comienza el curso de barbería y en qué horario son las clases", "fechas");
T("Hola buenas tardes me gustaría saber los valores de los cursos de barbería", "valor");
T("puedo pagar en cuotas?", "pago"); T("Donde", "donde"); T("cuanto sale el kit completo?", "herramientas");
T("donde transfiero el abono?", "inscribir", "valor"); T("mi hijo tiene 12, sirve?", "edad"); T("me devuelven el abono?", "devolucion");
// Lo que estos datos no resuelven no se contesta con cualquier cosa.
for (const t of ["cuanto gana un barbero?", "hay descuento si vamos dos?", "dan boleta o factura?", "en que fecha termina el curso?", "hay clases en feriados?", "ya transferí el abono", "puedo cambiar de fecha después de inscribirme?", "cuando es el próximo si este se llena?", "puedo ver las clases grabadas?", "el certificado es reconocido por el Estado?", "es muy caro, no tienen algo más barato?", "enseñan a cortar con tijera?", "enseñan a cobrar y fijar precios?", "el certificado sirve para trabajar?", "puedo ir a conocer el lugar antes de inscribirme?", "solo tienen esa fecha?"]) T(t);
T("es presencial o online?", "fechas");

for (const t of ["Malla valor", "Malla Valor Formas de pago", "Buena nico necesito mas info precio formas de pago malla", "Cuantos cupos quedan", "hola, quedan cupos para el curso de barbería?"]) assert.ok(directaDelCurso(t, "instagram"), t);
for (const t of ["cuanto vale?", "mi hijo tiene 12 y es zurdo, puede hacer el curso?", "quedan cupos si vamos mi hermano y yo desde Rancagua?"]) assert.equal(directaDelCurso(t, "whatsapp"), null, t);
assert.doesNotMatch(respuestaDelCurso("cuantos cupos quedan", "whatsapp")!, /quedan \*?\d/); assert.match(respuestaDelCurso("cuantos cupos quedan", "whatsapp")!, /quedan pocos/);
assert.ok(respuestaDelCurso("malla", "instagram")!.includes(MALLA_CURSO));
assert.ok(pideTodoElCurso("necesito toda la info") && pideTodoElCurso("Más información") && !pideTodoElCurso("info del metro"));
assert.ok(resumenCursoInstagram().length < 1000 && resumenCursoInstagram().includes(MALLA_CURSO) && !/PDF 👇/.test(resumenCursoInstagram()));
assert.ok(textoPrivadoCurso().includes("Respóndenos por aquí") && !textoPrivadoCurso().includes("otra duda"));

const cubiertas = PREGUNTAS_CURSO.filter((q) => respuestaDelCurso(q, "whatsapp")).length;
console.log(`Sin IA se responden ${cubiertas} de ${PREGUNTAS_CURSO.length} preguntas comunes`);
if (process.argv.includes("--ver")) for (const q of PREGUNTAS_CURSO) console.log(q, "→", temasDelCurso(q).join("+") || "(IA o persona)");
assert.ok(cubiertas >= 48);

(async () => {
  const sinIA = async () => null; let r;
  for (const t of ["Malla", "Malla valor", "Malla Valor Formas de pago", "2", "Si", "????", "cuanto vale?", "gracias"]) { r = await responderCursoInstagram(t, sinIA); assert.equal(r.avisar, false, t); assert.doesNotMatch(r.texto, /elige lo que quieres ver/, "no repite el menú"); }
  r = await responderCursoInstagram("quiero inscribirme", sinIA); assert.ok(r.avisar && r.texto.includes(PAGINA_CURSO));
  r = await responderCursoInstagram("dan factura?", sinIA); assert.ok(r.avisar && r.texto.includes(PAGINA_CURSO));
  assert.equal((await responderCursoInstagram("enseñan degradé?", async () => "Sí, se ve taper fade.")).texto, "Sí, se ve taper fade.");
  // WhatsApp completo: con y sin IA. Lo que antes terminaba en "déjame confirmarlo con el equipo".
  for (const conIA of [false, true]) {
    const enviados: string[] = [], historia: string[] = ["info del curso"], consultas: string[] = [], archivos: string[] = []; let n = 0;
    const datos: any = { negocio: { nombre: "Estudio Levels", direccion: null, telefono: null, linkReserva: "https://www.re-booking.cl/estudiolevels" }, horario: [], servicios: [], profesionales: [{ id: "p1", nombre: "Javier" }] };
    const deps: any = {
      ahora: () => Date.UTC(2026, 11, 28, 15), conMenu: true,
      repo: { negocio: async (id: string) => ({ tenantId: "T1", phoneNumberId: id, enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {}, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referencia: async () => null, referenciaAlternativa: async () => null },
      accion: async () => ({ motivo: "no_encontrada" }), responder: async (_n: any, _p: any, t: string) => { enviados.push(t); }, avisarAdministrador: async () => {},
      datosDelNegocio: async () => datos, mensajesDelCliente: async () => historia, registrarChat: async (r: any) => { if (r.direccion === "entrante") historia.push(r.texto); },
      archivos: { pedidos: (t: string, l: string) => archivosPedidos(t, l), enviar: async (_n: any, _p: any, a: any) => { archivos.push(a.clave); } },
      ia: async () => (conIA ? "RESPUESTA IA" : null), consultas: { abrir: async (_n: any, _c: any, _p: any, t: string) => { consultas.push(t); return true; } },
    };
    const h = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps });
    const decir = async (texto: string, boton?: string) => {
      const b = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `in.${++n}`, from: "56911112222", timestamp: "1", ...(boton ? { type: "interactive", interactive: { type: "list_reply", list_reply: { id: boton, title: texto } } } : { type: "text", text: { body: texto } }) }] } }] }] });
      const antes = enviados.length;
      await h.POST(new Request("https://t.invalid/w", { method: "POST", body: b, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(b).digest("hex")}` } }));
      return enviados.slice(antes).join("\n");
    };
    assert.match(await decir("Cuantos cupos quedan"), /quedan pocos/);
    assert.match(await decir("Valor", "c_valor"), /390\.000[\s\S]*inscribirte/); assert.match(await decir("Fechas", "c_fechas"), /lunes 4 de enero/);
    archivos.length = 0; const mv = await decir("Malla valor formas de pago"); assert.match(mv, /malla[\s\S]*|390/); assert.match(mv, /12 cuotas/); assert.deepEqual(archivos, ["malla-curso"], "la malla va una sola vez");
    archivos.length = 0; assert.match(await decir("2"), /CURSO DE BARBERÍA INICIAL/); assert.deepEqual(archivos, ["malla-curso"], "el 2 del menú da todo al tiro");
    assert.match(await decir("????"), /Qué te gustaría saber/);
    assert.match(await decir("se puede pagar con tarjeta de credito mi hermano?"), conIA ? /RESPUESTA IA/ : /12 cuotas/);
    assert.equal(consultas.length, 0, `nada de esto molesta al dueño: ${consultas}`);
    await decir("quiero inscribirme"); assert.ok(consultas.some((c) => c.includes("quiere inscribirse")), "la venta sí se avisa");
  }
  console.log("OK curso-datos");
})().catch((e) => { console.error(e); process.exitCode = 1; });
