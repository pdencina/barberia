// Botones del agente de punta a punta: cada uno contesta, no se repite, no cambia de tema ni molesta al equipo sin motivo. npx tsx scripts/test-agente-botones.ts (VER=1 imprime)
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
import { botonesDeLista } from "../src/lib/agente/reserva-chat";
import { claveDeBoton, FILAS_CURSO, FILAS_OTRAS, NOMBRES_BOTONES, opcionesCupo, opcionesDeDia, opcionesDeProfesional, pideOtraHora, textoDeBotonNuevo } from "../src/lib/agente/botones";

const AHORA = Date.UTC(2026, 11, 29, 15, 0), PAGO = "Para reservar trabajos químicos se transfiere un abono:\n• Estudio X\n• RUT: 11.111.111-1\n• Cuenta: 1000000001"; // martes 12:00
const base = (o: any = {}): any => ({
  negocio: { nombre: "Levels", direccion: "Calle 1", telefono: o.telefono ?? null, linkReserva: o.link ?? "https://www.re-booking.cl/estudiolevels/whatsapp" }, sucursales: [],
  horario: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, cerrado: dia === 0, abre: "10:00", cierra: "20:00" })),
  servicios: [{ id: "corte", nombre: "Corte de cabello", precio: 17000, duracionMin: 45 }, { id: "cb", nombre: "Corte + Barba simple", precio: 24000, duracionMin: 60 }, { id: "vi", nombre: "Visos", precio: 85000, duracionMin: 180 }],
  profesionales: ["Javier García", "Pablo Yañez", "Enzo Perez"].map((nombre, i) => ({ id: `p${i}`, nombre, duracionMin: 45, link: `https://www.re-booking.cl/${i}` })),
  personalizadas: o.sinBanco ? [] : [{ id: "a", claves: ["abono quimicos"], respuesta: PAGO }], botones: o.botones ?? null,
});
const LIBRES: Record<string, string[]> = { p0: ["13:00", "15:15", "16:45"], p1: ["10:15", "17:15"], p2: ["14:30", "18:00", "19:15"] };
export function chat(o: any = {}) {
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
  // 1. Ningún botón queda sin respuesta, repite lo mismo ni avisa sin motivo. Con la IA y sin ella, y aunque la oferta ya venció.
  const AVISAN = new Set(["c_cupo", "c_persona", "o_afuera", "o_atraso"]);
  for (const f of [...FILAS_CURSO, ...FILAS_OTRAS, ...opcionesCupo().lista.filas, ...["m1", "m2", "m3", "m4", "m5", "c_otras", "c_mas", "c_nogracias", "k_reservar", "k_trabajos", "k_menu", "h_mas", "h_prof", "q_p1", "q_noexiste", "d_2026-12-31", "h_pm_2026-12-29", "r1", "r3"].map((id) => ({ id, title: id }))]) {
    const c = chat({ citas: [{ profesional: "Javier García", fecha: "2026-12-30", hora: "11:30", servicio: "Corte" }] }), r = await c.toca(f.id);
    if (f.id === "c_otras") assert.match(r, /Qué te gustaría saber/); assert.ok(r.trim() && !/No entend|déjame confirmarlo/i.test(r), `${f.id} :: ${r}`); assert.equal(c.consultas.length > 0, AVISAN.has(f.id), `${f.id} avisos: ${c.consultas}`); assert.equal(c.avisos.length, 0, f.id);
    if (/^[hqdr]_?/.test(f.id)) assert.ok(!/curso/i.test(r), `${f.id} no lleva al curso :: ${r}`);
    if (f.id.startsWith("c_") && f.id !== "c_menu") assert.ok(!/Reserva aquí:|corte/i.test(r), `${f.id} no ofrece cortes :: ${r}`);
    assert.equal(c.toques.length, 1, f.id); assert.ok(NOMBRES_BOTONES[c.toques[0]], `${f.id} tiene nombre para el contador: ${c.toques[0]}`);
  }
  // 2. Corte nuevo: horas, «Otro día u hora», otro día, hora, datos y listo.
  {
    const c = chat(); await c.toca("m1"); assert.equal(c.botones()?.length, 3); assert.equal(c.botones()?.[2], "Otro día u hora");
    let r = await c.toca("h_mas"); assert.match(r, /Qué te acomoda más/); assert.ok(c.ids().includes("d_2026-12-31") && c.ids().includes("h_prof") && !c.ids().some((x) => /2027-01-03|h_am_2026-12-29/.test(x)), `sin domingo cerrado ni la mañana que ya pasó: ${c.ids()}`);
    r = await c.toca("d_2026-12-31"); assert.match(r, /jueves 31 de diciembre[\s\S]*tengo estas horas/i); await c.toca("r1"); await c.escribe("Ana Soto ana@correo.cl"); r = await c.toca("r1"); assert.match(r, /¡Listo, Ana!/); assert.equal(c.creadas[0].fecha, "2026-12-31"); assert.equal(c.consultas.length, 0);
    assert.deepEqual(c.toques, ["m1", "h_mas", "d_dia", "r_hora", "r_dato"]);
  }
  // 3. Elegir profesional; un día sin horas ofrece el siguiente; el servicio pedido no se pierde.
  {
    const c = chat({ conocido: true }); await c.escribe("quiero reservar"); await c.toca("h_prof"); assert.deepEqual(c.ids().slice(0, 3).sort(), ["q_p0", "q_p1", "q_p2"]);
    let r = await c.toca("q_p1"); assert.match(r, /Pablo Yañez/); assert.ok(!/https?:|En qué horario buscas/.test(r), r); assert.ok(c.ids().includes("r1") && c.ids().includes("h_mas")); r = await c.toca("r1"); assert.match(r, /Pablo Yañez[\s\S]*La confirmo/);
    r = await c.toca("d_2027-01-01"); assert.match(r, /no hay horas disponibles[\s\S]*Lo más próximo/i);
    const d = chat(); await d.escribe("quiero reservar visos mañana"); assert.equal(d.estado()?.datos.servicioId, "vi"); await d.toca("h_mas"); await d.toca("d_2026-12-31"); assert.equal(d.estado()?.datos.servicioId, "vi");
  }
  // 4. Cambiar su hora desde el recordatorio: elige el día tocando y la anterior se cancela sola.
  {
    const c = chat({ cambiando: true }); let r = await c.plantilla("Modificar mi cita"); assert.match(r, /¿Para cuándo la quieres\?/); assert.ok(!/Dime qué día/.test(r)); assert.ok(c.ids().includes("d_2026-12-31"));
    r = await c.toca("d_2026-12-31"); assert.match(r, /tengo estas horas/i); r = await c.toca("r1"); assert.match(r, /Cambié tu hora|Listo/); assert.deepEqual(c.reemplazos, ["reemplazada"]); assert.equal(c.toques[0], "t_modificar");
  }
  // 5. «Otras preguntas»: ver, cambiar y cancelar. Cancelar nunca borra nada con un solo toque.
  {
    const cita = [{ profesional: "Javier García", fecha: "2026-12-30", hora: "11:30", servicio: "Corte" }];
    const c = chat({ citas: cita }); await c.toca("m4"); let r = await c.toca("o_mihora"); assert.match(r, /Javier García/); r = await c.toca("o_cancelar"); assert.match(r, /¿Quieres cancelarla\?/); assert.deepEqual(c.botones(), ["Sí, cancelarla", "Cambiar mi hora", "No, la mantengo"]); assert.equal(c.reemplazos.length, 0); r = await c.toca("o_mantener"); assert.equal(c.reemplazos.length, 0); assert.ok(r && !/Cancelé/.test(r), r); r = await c.toca("o_si_cancelar"); assert.match(r, /Cancelé tu hora/);
    const d = chat({ citas: cita }); await d.toca("m4"); r = await d.toca("o_cambiar"); assert.ok(d.ids().includes("h_prof"), r); await d.toca("d_2026-12-31"); r = await d.toca("r1"); assert.match(r, /Listo/); assert.deepEqual(d.reemplazos, ["reemplazada"]);
    assert.match(await chat().toca("o_llegar"), /Calle 1/); assert.match(await chat().toca("o_persona"), /Cuéntame/); assert.match(await chat({ telefono: "+56 9 1234 5678" }).toca("o_persona"), /wa\.me\/56912345678/);
  }
  // 6. Curso hasta el abono: resumen + malla + siguiente paso, cupo, transferencia. El equipo se entera una sola vez.
  {
    const c = chat(); let r = await c.escribe("Hola, quiero información sobre el curso de barbería"); assert.match(r, /390\.000[\s\S]*Malla\.pdf[\s\S]*Te ayudo con algo más/); assert.deepEqual(c.botones(), ["Reservar mi cupo", "Formas de pago", "Tengo una duda"]);
    r = await c.toca("c_valor"); assert.match(r, /12 cuotas/); assert.deepEqual(c.botones(), ["Reservar mi cupo", "Fechas y horarios", "Tengo una duda"]); assert.equal(r.split("\n---\n").length, 1, "respuesta y botones en un solo mensaje");
    await c.toca("c_mas"); await c.toca("c_llevar"); r = await c.toca("c_cupo"); assert.match(r, /100\.000[\s\S]*¿Cómo prefieres pagarlo\?/); assert.equal(c.consultas.length, 1); assert.match(c.consultas[0], /🔥 CURSO, quiere inscribirse/);
    r = await c.toca("c_tarjeta"); assert.match(r, /estudiolevels\.cl\/cursos/); r = await c.toca("c_transf"); assert.match(r, /RUT: 11\.111\.111-1/); assert.equal(c.consultas.length, 1);
    const d = chat(); await d.escribe("info del curso"); r = await d.escribe("quiero inscribirme"); assert.match(r, /Cómo prefieres pagarlo/); assert.equal(d.consultas.length, 1);
    assert.match(await chat({ sinBanco: true }).toca("c_transf"), /estudiolevels\.cl\/cursos/);
  }
  // Caso real (26 dic 2026): en el curso mandó «4» dos veces y recibió dos veces «Escribe tu consulta». Ahora siempre salen opciones.
  { const c = chat(); await c.escribe("Hola, quiero información sobre el curso de barbería"); for (const t of ["44", "44", "55"]) { const r = await c.escribe(t); assert.doesNotMatch(r, /Escribe tu consulta/); assert.match(r, /Qué te gustaría saber/, t); assert.ok(c.ids().includes("c_cupo") && c.ids().includes("c_persona"), t); } assert.match(await c.escribe("7"), /youtu/, "con la lista a la vista, 7 es la opción 7"); }
  // 7. Volver al menú a mitad de camino, y pasar del curso a una hora.
  {
    const c = chat(); await c.toca("m2"); await c.toca("c_mas"); let r = await c.toca("c_menu"); assert.match(r, /Elige una opción/); r = await c.toca("m1"); assert.match(r, /tengo estas horas/); r = await c.toca("h_mas"); assert.match(r, /Qué te acomoda/); r = await c.toca("m4"); assert.match(r, /qué necesitas/i); r = await c.escribe("menú"); assert.match(r, /Elige una opción/);
    const d = chat(); await d.toca("m2"); r = await d.toca("m4"); assert.match(r, /qué necesitas/i, "«Otras preguntas» del menú no queda atrapado en el curso");
  }
  // 8. Precios y horarios termina ofreciendo horas; quien ya tiene hora no recibe otra oferta.
  { const c = chat(), r = await c.toca("m3"); assert.match(r, /17\.000[\s\S]*\n---\n[\s\S]*tengo estas horas/); assert.ok(!/Reserva aquí:/.test(r), r); const d = chat({ citas: [{}] }); assert.ok(!/tengo estas horas/.test(await d.toca("m3"))); }
  // 9. Si fallan los botones: opciones numeradas, y se puede contestar con el número o con palabras.
  {
    const c = chat({ sinBotones: true }); await c.escribe("quiero reservar"); let r = await c.escribe("otro día"); assert.match(r, /Qué te acomoda más/); assert.equal(c.consultas.length, 0);
    await c.toca("h_mas"); assert.match(c.sent[c.sent.length - 1], /\n1\. Hoy en la tarde\n[\s\S]*Responde con el número/); const n = /(\d+)\. Jue 31 de diciembre/.exec(c.sent[c.sent.length - 1])![1]; r = await c.escribe(n); assert.match(r, /31 de diciembre/); r = await c.escribe("1"); assert.match(r, /nombre completo/);
    const d = chat({ sinBotones: true }); r = await d.toca("m4"); assert.match(r, /6\. Cómo llegar/); assert.match(await d.escribe("6"), /Calle 1/);
    const e = chat({ sinBotones: true }); await e.escribe("info del curso"); r = await e.escribe("1"); assert.match(r, /1\. Con tarjeta/); r = await e.escribe("2"); assert.match(r, /RUT: 11/);
    const f = chat({ sinBotones: true }); await f.toca("h_prof"); r = await f.escribe("2"); assert.match(r, /Pablo Yañez/);
  }
  // 10. Otro negocio nunca ve botones ni datos del curso.
  { const c = chat({ link: "https://www.re-booking.cl/otro", ia: "Sí, damos clases de uñas a alumnas." }); for (const t of ["hacen clases?", "tienen curso?"]) { await c.escribe(t); assert.ok(!c.ids().some((x) => x.startsWith("c_")), t); } for (const id of ["c_cupo", "c_transf"]) { const r = await chat({ link: "https://www.re-booking.cl/otro", ia: null }).toca(id); assert.ok(!/390|100\.000|estudiolevels/.test(r), r); } }
  // 11. El contador no frena nada y no guarda a quién ni cuándo.
  { const c = chat({ contadorCae: true }); assert.match(await c.toca("m1"), /tengo estas horas/); assert.equal(claveDeBoton("d_2026-12-31"), "d_dia"); assert.equal(claveDeBoton("q_abc-1"), "q_profesional"); assert.equal(claveDeBoton("<script>"), null); }
  // 13. Frases reales después de ver horas: nunca la misma lista ni un aviso al equipo.
  for (const t of ["Que horas mas tienes?", "otro dia", "Ninguna me sirve", "no puedo a esas horas", "Tienen otro horario?", "mas horas", "hay otras horas?", "qué otros días tienen"]) { const c = chat(); await c.escribe("quiero reservar"); const r = await c.escribe(t); assert.match(r, /Qué te acomoda más/, `${t} :: ${r}`); assert.equal(c.consultas.length, 0, t); }
  for (const t of ["con otro barbero", "hay otro profesional?"]) { const c = chat(); await c.escribe("quiero reservar"); assert.match(await c.escribe(t), /Con quién te gustaría/, t); }
  for (const t of ["mañana a las 5", "el viernes", "la de las 13:00", "con pablo", "otra cosa", "otro corte", "que hora es mi cita", "quiero otra hora para mi hijo"]) assert.equal(pideOtraHora(t), null, t);
  // 14. La malla va una vez, no con cada botón.
  { const c = chat(); await c.escribe("info del curso"); for (const id of ["c_llevar", "c_mas", "c_persona", "c_lugar", "c_cupo"]) await c.toca(id); assert.deepEqual(c.archivos, ["Malla.pdf"]); }
  // 12. Fechas largas y horarios raros.
  { const o = opcionesDeDia(base(), "2026-09-08", 600); assert.ok(o.lista.filas.every((f) => f.title.length <= 24)); assert.equal(textoDeBotonNuevo("d_2026-13-01"), null); assert.equal(textoDeBotonNuevo("h_pm_2026-12-30"), "tienen horas el 30 de diciembre en la tarde"); const muchos = base(); muchos.profesionales = Array.from({ length: 13 }, (_, i) => ({ id: `x${i}`, nombre: `Persona Número${i} Apellidolargo`, link: "" })); const p = opcionesDeProfesional(muchos, ["x12"])!; assert.equal(p.lista.filas.length, 10); assert.equal(p.lista.filas[0].id, "q_x12"); }
  console.log("OK botones");
}
if (/test-agente-botones/.test(process.argv[1] ?? "")) main().catch((e) => { console.error(e); process.exitCode = 1; });
