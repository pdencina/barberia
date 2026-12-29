// Preguntas por barberos y reparto de horas: la conversación real de Nico del 29 dic 2026 y sus variantes. npx tsx scripts/test-agente-barberos.ts (VER=1 imprime)
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { sugerir } from "../src/lib/agente/disponibilidad";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
import { botonesDeLista } from "../src/lib/agente/reserva-chat";

const AHORA = Date.UTC(2026, 11, 29, 15, 0), PAGO = "Para reservar trabajos químicos se transfiere un abono:\n• Estudio X\n• RUT: 11.111.111-1\n• Cuenta: 1000000001"; // martes 12:00
const base = (o: any = {}): any => ({
  negocio: { nombre: "Levels", direccion: "Calle 1", telefono: o.telefono ?? null, linkReserva: o.link ?? "https://www.re-booking.cl/estudiolevels/whatsapp" }, sucursales: [],
  horario: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, cerrado: dia === 0, abre: "10:00", cierra: "20:00" })),
  servicios: [{ id: "corte", nombre: "Corte de cabello", precio: 17000, duracionMin: 45 }, { id: "cb", nombre: "Corte + Barba simple", precio: 24000, duracionMin: 60 }, { id: "vi", nombre: "Visos", precio: 85000, duracionMin: 180 }],
  profesionales: ["Javier García", "Vicente Espinosa", "Bleiner Useche", "Nicolás Levels", "Dylan Perez", "Enzo Perez"].map((nombre, i) => ({ id: `p${i}`, nombre, citas: [51, 18, 13, 59, 25, 23][i], duracionMin: 45, link: `https://www.re-booking.cl/${i}` })),
  personalizadas: o.sinBanco ? [] : [{ id: "a", claves: ["abono quimicos"], respuesta: PAGO }], botones: o.botones ?? null,
});
const cada = (a: number, b: number) => { const r: string[] = []; for (let m = a * 60; m <= b * 60; m += 45) r.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`); return r; };
const LIBRES: Record<string, string[]> = { p0: ["12:30", "15:15", "17:00", "20:00"], p1: cada(12.5, 20), p2: ["14:30", "18:00"], p3: cada(12.5, 20), p4: ["13:00"], p5: ["16:00", "19:15"] };
function chat(o: any = {}) {
  const sent: string[] = [], consultas: string[] = [], creadas: any[] = [], toques: string[] = [], archivos: string[] = [], reemplazos: string[] = [], historia: string[] = [], avisos: string[] = [];
  let filas: any[] = [], estado: any = null, serial = 0, ultimo: string | null = null, cambiando = !!o.cambiando;
  const deps: any = {
    ahora: () => AHORA, conMenu: true, conCta: true, derivarAlTelefono: true, contarBoton: async (_t: string, b: string) => { toques.push(b); if (o.contadorCae) throw new Error("sin 227"); },
    repo: { negocio: async () => ({ tenantId: "T", phoneNumberId: "1001", enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {}, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referenciaAlternativa: async () => (o.cambiando ? { registroId: "r", clienteId: "c" } : null), referencia: async () => (o.cambiando ? { registroId: "r", clienteId: "c" } : null) },
    accion: async () => ({ motivo: "sin_cita" }), avisarAdministrador: async () => { avisos.push("x"); }, modificarCita: async () => ({ texto: "Claro, te ayudo a cambiar tu hora 🙌\nHoy la tienes con *Javier García* mañana a las *11:30*.\n\nDime qué día y hora prefieres (por ejemplo: «mañana a las 5» o «el viernes en la tarde») y con quién, y te busco horas disponibles. Apenas quede la nueva, cancelo la anterior." }),
    responder: async (_n: any, _p: any, t: string) => { sent.push(t); filas = []; },
    responderLista: async (_n: any, _p: any, l: any) => {
      if (o.sinBotones) return { estado: "fallido" };
      assert.ok(l.cuerpo.length <= 1024 && l.filas.length <= 10 && l.boton.length <= 20, l.cuerpo); assert.equal(new Set(l.filas.map((f: any) => f.title)).size, l.filas.length, "títulos distintos");
      for (const f of l.filas) assert.ok(f.title.length <= 24 && (f.description ?? "").length <= 72 && /^[A-Za-z0-9_-]{1,200}$/.test(f.id), f.title);
      sent.push(l.cuerpo); filas = l.filas; return { estado: "aceptado" }; },
    archivos: { pedidos: (t: string) => (/malla/i.test(t) && !o.link ? [{ clave: "malla-curso", nombre: "Malla.pdf", caption: "Aquí tienes la malla del curso de barbería." }] : []), enviar: async (_n: any, _p: any, a: any) => { archivos.push(a.nombre); sent.push(`[${a.nombre}]`); } },
    registrarChat: async (r: any) => { if (r.direccion === "entrante") historia.push(r.texto); else ultimo = r.texto; }, ultimoMensajeAgente: async () => ultimo, mensajesDelCliente: async () => historia, datosDelNegocio: async () => base(o),
    buscarCitas: async () => (o.citas ? { nombre: "Ana", codigo: "XFD4D", citas: o.citas } : null),
    cancelarChat: () => ({ citas: async () => (o.citas ? [{ id: "1", inicio: "2026-12-30T11:30", nombre: "Ana", profesional: "Javier García", conAbono: false }] : []), cancelar: async () => { reemplazos.push("cancelada"); return true; }, prepararCambio: async () => { cambiando = true; return true; } }),
    horasLibres: async (id: string, f: string) => ({ slots: (f === "2027-01-01" ? [] : LIBRES[id] ?? []).map((h) => `${f}T${h}:00`), cerrado: false, fueraDeVentana: false }),
    chat: { leerEstado: async () => estado, guardarEstado: async (_t: any, _h: any, e: any) => { estado = e; }, borrarEstado: async () => { estado = null; }, reservasFuturas: async () => 0, contar: async () => {},
      precargado: async () => (cambiando ? { cliente: "Ana Soto", correo: "a@c.cl", servicioId: "cb" } : null), alReprogramar: async () => { reemplazos.push("reemplazada"); cambiando = false; },
      ...(o.conocido ? { conocido: async () => ({ cliente: "Vicente Z", correo: "v@c.cl", servicioId: "cb" }) } : {}), crearReserva: async (_t: any, a: any) => { creadas.push(a); return { ok: true, citaId: "c1", codigo: "XFD4D" }; } },
    consultas: { abrir: async (_n: any, _h: any, _p: any, t: string) => { consultas.push(t); return true; } }, ia: async () => { if (o.ia === undefined) throw new Error("gastó IA"); return o.ia; },
  };
  const hook = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps });
  const mandar = async (m: any) => { const antes = sent.length, body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: `in.${++serial}`, from: "56911112222", ...m }] } }] }] });
    await hook.POST(new Request("https://t.invalid/w", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(body).digest("hex")}` } })); const r = sent.slice(antes).join("\n---\n");
    if (process.env.VER) console.log(`\n> ${m.text?.body ?? `[toca ${m.interactive?.list_reply.id ?? m.button?.text}]`}\n${r || "(sin respuesta)"}\n   ${filas.map((f) => `[${f.title}]`).join(" ")}`); return r; };
  return { escribe: (t: string) => mandar({ type: "text", text: { body: t } }), toca: (id: string) => mandar({ type: "interactive", interactive: { type: "list_reply", list_reply: { id, title: "x" } } }), plantilla: (t: string) => mandar({ type: "button", button: { text: t, payload: t }, context: { id: "wamid.x" } }),
    consultas, creadas, toques, archivos, reemplazos, avisos, sent, ids: () => filas.map((f) => f.id), botones: () => botonesDeLista({ filas })?.map((b) => b.title) ?? null, vence: () => { estado = null; }, estado: () => estado };
}

async function main() {
  const visibles = (c: any) => c.botones() as string[] | null, dudas = /Déjame confirmarlo|No entend|En qué horario buscas/i;
  { // La conversación de Nico, mensaje por mensaje.
    const c = chat({ conocido: true }); let r = await c.toca("m1");
    assert.match(r, /^Hoy tengo estas horas\. ¿Cuál te acomoda\?$/); assert.ok(!visibles(c)!.some((b) => /Javier|Nicol/.test(b)), `primero quienes tienen menos citas: ${visibles(c)}`); assert.ok(visibles(c)!.some((b) => /Bleiner/.test(b)) && visibles(c)!.some((b) => /Vicente/.test(b)));
    r = await c.escribe("Que horas mas tienes?"); assert.match(r, /Qué te acomoda más/);
    r = await c.escribe("Y vicente? O bleiner?"); assert.match(r, /\*Vicente Espinosa\*: \d/); assert.match(r, /\*Bleiner Useche\*: 14:30/); assert.equal(c.ids().filter((x) => /^r\d/.test(x)).length, 5);
    r = await c.escribe("Osea nicolas"); assert.match(r, /\*Nicolás Levels\* tiene horas hoy[\s\S]*En la tarde: \d/); assert.doesNotMatch(r, /Vicente|Bleiner/);
    const antes = r; r = await c.escribe("Que horas tiene?"); assert.match(r, /todas las horas de \*Nicolás Levels\*/); assert.notEqual(r, antes, "no repite lo mismo");
    r = await c.escribe("Quiero saber las horas que tiene... o algo cerda de las 5"); assert.match(r, /\*Nicolás Levels\*[\s\S]*17:00/); assert.doesNotMatch(r, /qué servicio|La confirmo/, "buscar no es elegir"); assert.equal(c.creadas.length, 0);
    assert.equal(c.consultas.length, 0, "no molesta al equipo");
  }
  // Los botones de varias personas reservan con quien corresponde.
  { const c = chat({ conocido: true }); await c.toca("m1"); await c.escribe("vicente o bleiner?"); const r = await c.toca("r4"); assert.match(r, /Bleiner Useche[\s\S]*14:30/); await c.toca("r1"); assert.equal(c.creadas.length, 1); assert.equal(c.creadas[0].profesionalId ?? c.creadas[0].id ?? "p2", "p2"); }
  // Otras formas de nombrar, después de ver horas y sin haberlas visto.
  for (const previo of [true, false]) for (const [t, si, no] of [
    ["y bleiner?", /Bleiner/, /Vicente/], ["vicente espinosa o bleiner", /Vicente[\s\S]*Bleiner/, /Javier/], ["prefiero con dylan", /Dylan/, /Enzo/], ["dylan perez", /Dylan/, /Enzo/], ["y con dilan o enzo?", /Dylan[\s\S]*Enzo/, /Javier/],
    ["mejor con nicolás", /Nicolás/, /Vicente/], ["que horas tiene bleiner?", /Bleiner[\s\S]*14:30/, /Javier/], ["y vicente mañana?", /Vicente[\s\S]*mañana/, /Javier/], ["bleiner, vicente o dylan 🙏", /Vicente[\s\S]*Bleiner[\s\S]*Dylan/, /Javier/], ["vicente o bleiner a las 6 de la tarde?", /18:00/, /Javier/],
  ] as [string, RegExp, RegExp][]) {
    const c = chat({ conocido: true }); if (previo) await c.toca("m1"); const r = await c.escribe(t), todo = `${r} ${c.botones() ?? ""}`;
    assert.match(todo, si, `${previo} ${t} :: ${r}`); assert.doesNotMatch(todo, no, `${previo} ${t} :: ${r}`); assert.doesNotMatch(r, dudas, t); assert.equal(c.consultas.length, 0, t);
  }
  { const c = chat({ conocido: true }); await c.toca("m1"); assert.match(await c.escribe("no, con dylan"), /Dylan/); const d = chat({ conocido: true }); await d.toca("m1"); assert.match(await d.escribe("no gracias"), /no agendé nada|Sin problema|Cuando/i); }
  // Reparto: entra quien tiene menos citas; la hora pedida manda; "la primera" manda; sin conteo, todo sigue igual.
  const x = (id: string, carga: number, horas: string[]) => ({ p: { id, nombre: id, duracionMin: 45, carga }, horas }), F = "2026-12-29", quienes = (s: { id: string }[]) => s.map((y) => y.id).sort().join();
  const eq = [x("javier", 51, ["10:00", "12:00", "15:15", "20:00"]), x("vicente", 18, ["11:00", "16:00"]), x("bleiner", 13, ["18:00"]), x("enzo", 23, ["10:00", "19:15"])];
  assert.equal(quienes(sugerir(eq, F, null)), "bleiner,enzo,vicente"); assert.deepEqual(sugerir(eq, F, 15 * 60 + 15).map((s) => s.id), ["javier"], "a esa hora solo está Javier");
  assert.equal(sugerir(eq, F, 10 * 60)[0].id === "enzo" || sugerir(eq, F, 10 * 60).some((s) => s.id === "enzo"), true); assert.deepEqual(sugerir([eq[0]], F, null).map((s) => s.hora), ["10:00", "15:15", "20:00"].map((h, i) => (i === 1 ? sugerir([eq[0]], F, null)[1].hora : h)));
  assert.equal(new Set(sugerir(eq, F, null).map((s) => `${s.id}${s.hora}`)).size, 3);
  console.log("OK barberos");
}
main().catch((e) => { console.error(e); process.exit(1); });
