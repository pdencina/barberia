// Cerrar la cita en pocos mensajes, con frases reales de clientes (26 nov al 29 dic 2026). Sin red, sin base y sin IA.
// Ejecutar: npx tsx scripts/test-agente-cierre.ts   (VER=1 imprime las conversaciones)
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
import { botonesDeLista } from "../src/lib/agente/reserva-chat";
import type { ResultadoCerebro } from "../src/lib/agente/cerebro";

const AHORA = Date.UTC(2026, 11, 29, 15, 0), HOY = "2026-12-29"; // martes, 12:00 en Chile
const datos: any = {
  negocio: { nombre: "Levels", direccion: "Calle 1", telefono: null, linkReserva: "https://www.re-booking.cl/estudiolevels/whatsapp" }, sucursales: [],
  horario: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, cerrado: false, abre: "10:00", cierra: "20:00" })),
  servicios: [{ id: "corte", nombre: "Corte de cabello ", precio: 17000, duracionMin: 45 }, { id: "cb", nombre: "Corte + Barba simple", precio: 24000, duracionMin: 60 }, { id: "cc", nombre: "Corte + Cejas", precio: 18000, duracionMin: 45 }],
  profesionales: ["Javier García", "Pablo Yañez", "Enzo Perez", "Vicente Espinosa", "Dylan Rojas"].map((nombre, i) => ({ id: `p${i}`, nombre, duracionMin: 45, link: `https://www.re-booking.cl/${i}` })),
};
const LIBRES: Record<string, string[]> = { p0: ["13:00", "15:15", "16:45", "20:15"], p1: ["13:00", "17:15"], p2: ["14:30", "18:00"], p3: ["15:15"], p4: ["19:00"] };
type Opc = { conocido?: any; reserva?: any; citas?: any[]; cerebro?: (t: string) => ResultadoCerebro | null };
function chat(o: Opc = {}) {
  const sent: string[] = [], consultas: string[] = [], creadas: any[] = [], pasos: string[] = [], guardados: any[] = [], pensados: string[] = []; let filas: any[] = [], estado: any = null, serial = 0;
  const deps: any = {
    ahora: () => AHORA, conMenu: true, conCta: true, derivarAlTelefono: true,
    repo: { negocio: async () => ({ tenantId: "T", phoneNumberId: "1001", enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {}, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referenciaAlternativa: async () => null, referencia: async () => null },
    accion: async () => ({ motivo: "sin_cita" }), responder: async (_n: any, _p: any, t: string) => { sent.push(t); filas = []; }, avisarAdministrador: async () => {},
    responderLista: async (_n: any, _p: any, l: any) => { assert.ok(l.cuerpo.length <= 1024, "WhatsApp admite 1024 caracteres"); for (const f of l.filas) assert.ok(f.title.length <= 24 && (f.description ?? "").length <= 72, f.title); sent.push(l.cuerpo); filas = l.filas; return { estado: "aceptado" }; },
    registrarChat: async (r: any) => { guardados.push(r); }, datosDelNegocio: async () => datos,
    ...(o.citas ? { buscarCitas: async () => ({ citas: o.citas }) } : {}),
    horasLibres: async (id: string, f: string) => ({ slots: (LIBRES[id] ?? []).map((h) => `${f}T${h}:00`), cerrado: false, fueraDeVentana: false }),
    chat: { leerEstado: async () => estado, guardarEstado: async (_t: any, _h: any, e: any) => { estado = e; }, borrarEstado: async () => { estado = null; }, reservasFuturas: async () => 0,
      crearReserva: async (_t: any, a: any) => { creadas.push(a); if (o.reserva === "cae") throw new Error("agenda"); return o.reserva ?? { ok: true, citaId: "c1", codigo: "XFD4D" }; }, contar: async (_t: any, c: string) => { pasos.push(c); }, ...(o.conocido ? { conocido: async () => o.conocido } : {}) },
    consultas: { abrir: async (_n: any, _h: any, _p: any, t: string) => { consultas.push(t); return true; } },
    ...(o.cerebro ? { cerebro: { activo: async () => true, pensar: async (_n: any, _h: any, _p: any, t: string) => { pensados.push(t); return o.cerebro!(t); } } } : {}),
  };
  const hook = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps });
  const mandar = async (m: any) => { const antes = sent.length; const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `in.${++serial}`, from: "56911112222", ...m }] } }] }] });
    await hook.POST(new Request("https://t.invalid/w", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(body).digest("hex")}` } })); const r = sent.slice(antes).join("\n---\n"); if (process.env.VER) console.log(`\n> ${m.text?.body ?? `[toca ${m.interactive.list_reply.id}]`}\n${r || "(sin respuesta)"}`); return r; };
  return { escribe: (t: string) => mandar({ type: "text", text: { body: t } }), toca: (id: string) => mandar({ type: "interactive", interactive: { type: "list_reply", list_reply: { id, title: "x" } } }), consultas, creadas, pasos, guardados, pensados, filas: () => filas, estado: () => estado, vence: () => { estado = null; } };
}
const VICENTE = { cliente: "Vicente Zuñiga", correo: "v@correo.cl", servicioId: "cb" };

const primera = (c: { filas: () => readonly { title: string }[] }) => /^13:00 PM · /.test(c.filas()[0]?.title ?? "");
async function main() {
  // 1. Quien pide hora ve horas concretas para tocar en la PRIMERA respuesta.
  for (const t of ["Hola, quiero reservar una hora", "1", "Tienen horas disponibles para hoy?", "¿Como puedo reservar una hora y puedo llegar por orden de llegada a su salón?📆", "Necesito un corte"]) {
    const c = chat(), r = await c.escribe(t);
    assert.ok(primera(c), `${t} :: ${r}`); assert.ok(r.includes("tengo estas horas") && !/También atiende|O reserva tú|\n1\. /.test(r) , `${t}: el mensaje no repite lo que ya va en los botones :: ${r}`); assert.equal(botonesDeLista({ filas: c.filas() })?.length, 3, `${t}: tres botones a la vista`); assert.equal(c.consultas.length, 0, t);
  }
  // 2. Cliente de siempre: hora, "sí" y listo. No se le piden nombre, correo ni servicio.
  {
    const c = chat({ conocido: VICENTE }); await c.escribe("Hola, quiero reservar una hora");
    let r = await c.toca("r2"); assert.match(r, /Perfecto, Vicente!/); assert.match(r, /Corte \+ Barba simple \(\$24\.000\)/); assert.ok(!/correo|nombre completo/i.test(r), r); assert.equal(botonesDeLista({ filas: c.filas() })?.length, 3, "confirmar es un toque");
    r = await c.toca("r1"); assert.match(r, /¡Listo, Vicente! Tu hora quedó agendada/); assert.match(r, /XFD4D/);
    assert.equal(c.creadas.length, 1); assert.deepEqual([c.creadas[0].nombre, c.creadas[0].correo, c.creadas[0].servicioId], ["Vicente Zuñiga", "v@correo.cl", "cb"]);
    assert.deepEqual(c.pasos.filter((x) => /horas|reservas/.test(x)), ["ofertas_horas", "reservas_iniciadas", "reservas_cerradas"], "se puede medir cada paso");
    assert.ok(c.guardados.some((g) => g.tipo === "lista" && /Te la dejo así/.test(g.texto)), "lo que se manda como lista queda en la conversación");
  }
  // 3. Cambia de servicio o reserva para otra persona sin empezar de nuevo.
  {
    const c = chat({ conocido: VICENTE }); await c.escribe("quiero agendar"); await c.escribe("2");
    let r = await c.escribe("solo corte y cejas"); assert.match(r, /Corte \+ Cejas/); assert.equal(c.creadas.length, 0); await c.escribe("si dale"); assert.equal(c.creadas[0].servicioId, "cc");
    const d = chat({ conocido: VICENTE }); await d.escribe("quiero agendar"); await d.toca("r1"); r = await d.escribe("no, es para mi hijo"); assert.match(r, /nombre completo de quien viene/);
    r = await d.escribe("Mateo Zuñiga"); assert.match(r, /¡Listo, Mateo!/); assert.equal(d.creadas[0].nombre, "Mateo Zuñiga");
    const e = chat({ conocido: VICENTE }); await e.escribe("quiero agendar"); await e.toca("r1"); r = await e.toca("r2"); assert.match(r, /Qué servicio quieres/); r = await e.toca("r1"); assert.match(r, /¡Listo, Vicente!/); assert.equal(e.creadas[0].servicioId, "corte");
    const f = chat({ conocido: VICENTE }); await f.escribe("quiero agendar"); await f.toca("r1"); r = await f.escribe("no gracias"); assert.match(r, /no agendé nada/); assert.equal(f.creadas.length, 0);
  }
  // 4. Cliente nuevo: datos en un mensaje y servicio.
  {
    const c = chat(); await c.escribe("quiero reservar"); await c.toca("r1"); await c.escribe("Ana Soto\nana@correo.cl"); const r = await c.toca("r1");
    assert.match(r, /¡Listo, Ana!/); assert.equal(c.creadas.length, 1);
  }
  // 5. La reserva que se perdió el 26 dic: la agenda falla, la lista venció o tocó el menú. Nunca termina en el curso.
  {
    const c = chat({ conocido: VICENTE, reserva: "cae" }); await c.escribe("quiero reservar"); await c.toca("r1"); const r = await c.toca("r1");
    assert.match(r, /Una persona te ayudará/); assert.ok(!/curso/i.test(r)); assert.match(c.consultas[0], /URGENTE[\s\S]*Vicente Zuñiga/);
    const d = chat(); await d.escribe("quiero reservar"); await d.toca("r1"); d.vence(); const v = await d.toca("r2"); assert.ok(!/curso/i.test(v), v); assert.ok(primera(d), v);
    const e = chat(); await e.escribe("quiero reservar"); await e.toca("r1"); await e.escribe("Ana Soto ana@correo.cl"); await e.toca("m2"); assert.equal(e.estado()?.etapa, "datos"); const s = await e.escribe("corte de cabello"); assert.match(s, /¡Listo, Ana!/);
    const f = chat({ conocido: VICENTE, reserva: { ok: false, motivo: "ocupada" } }); await f.escribe("quiero reservar"); await f.toca("r1"); const o = await f.escribe("sí"); assert.match(o, /se acaba de ocupar\.\s+Hoy tengo estas horas/); assert.ok(primera(f)); assert.equal(f.estado()?.etapa, "oferta");
  }
  // 6. Precio: la respuesta y, enseguida, horas para tocar.
  for (const t of ["Hola que valor tiene", "Cuanto cuesta el corte de cabello?", "precio"]) { const c = chat(), r = await c.escribe(t); assert.match(r, /17\.000/, `${t} :: ${r}`); assert.ok(primera(c), `${t} :: ${r}`); assert.ok(r.includes("tengo estas horas") && !/También atiende|O reserva tú|\n1\. /.test(r) , `${t}: el mensaje no repite lo que ya va en los botones :: ${r}`); assert.equal(c.consultas.length, 0, t); }
  { const c = chat(), r = await c.escribe("cuanto vale el curso de barberia"); assert.ok(!primera(c), "del curso no se ofrecen cortes"); }
  { const c = chat({ cerebro: () => ({ tipo: "preguntar", texto: "¿Qué valor?" }) }), r = await c.escribe("Hola que valor tiene"); assert.equal(c.pensados.length, 0); assert.ok(/17\.000[\s\S]*\n---\n[\s\S]*tengo estas horas/.test(r) && primera(c), "con la IA encendida también da el precio altiro"); }
  // 7. Seguimientos de hora.
  {
    const c = chat(); await c.escribe("quiero reservar"); let r = await c.escribe("4 de la tarde ?"); assert.match(JSON.stringify(c.filas()), /15:15|16:45/);
    r = await c.escribe("con pablo a las 17:15"); assert.match(r, /Pablo Yañez[\s\S]*17:15/);
    const d = chat(); await d.escribe("tienen hora mañana?"); r = await d.toca("r1"); assert.match(r, /mañana a las \*13:00/);
    const e = chat(); await e.escribe("con javier"); r = await e.toca("r2"); assert.match(r, /Javier García[\s\S]*15:15/);
  }
  // 8. Comentarios que no piden nada: no molestan al equipo ni reciben «No entendí».
  for (const t of ["Jajaj", "Ya genial", "No ,muchas gracias y ahí estaré", "Okey 👍", "jajaja 😂"]) { const c = chat(), r = await c.escribe(t); assert.equal(c.consultas.length, 0, t); assert.ok(r && !/No entend|equipo/i.test(r), `${t} :: ${r}`); }
  // Caso real 29 dic: "¿Y los precios?" da la lista ordenada en un mensaje y las horas en otro; quien ya tiene hora no recibe otra oferta.
  { const c = chat({ cerebro: () => ({ tipo: "responder", texto: "no debería llegar a la IA" }) }), r = await c.escribe("Y los precios?"); assert.equal(c.pensados.length, 0); assert.match(r, /^\*Cortes\*\n• [\s\S]*\n---\nHoy tengo estas horas/); assert.ok(primera(c)); }
  { const c = chat({ citas: [{}], cerebro: () => ({ tipo: "responder", texto: "Sí, el corte cuesta *$17.000*." }) }), r = await c.escribe("No que el corte vale 17.000?"); assert.equal(r, "Sí, el corte cuesta *$17.000*."); }
  // 9. Agente inteligente: entiende mensajes de una palabra y ofrece horas cuando ayudan.
  {
    const c = chat({ cerebro: () => ({ tipo: "responder", texto: "Sí, atendemos niños 🙌", ofrecerHoras: true }) }); let r = await c.escribe("mi hijo tiene 5 años, lo atienden?"); assert.match(r, /niños[\s\S]*\n---\n/); assert.ok(primera(c)); assert.equal(c.estado()?.etapa, "oferta");
    const d = chat({ cerebro: () => ({ tipo: "accion", accion: "ver_horas", consulta: "tienen horas" }) }); r = await d.escribe("pelito"); assert.deepEqual(d.pensados, ["pelito"]); assert.ok(primera(d), r);
    const e = chat({ cerebro: () => ({ tipo: "accion", accion: "ver_horas", consulta: "tienen horas" }) }); await e.escribe("quiero reservar"); await e.toca("r1"); assert.equal(e.pensados.length, 0, "los pasos claros no gastan IA");
  }
  console.log("OK cierre de citas"); void HOY;
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
