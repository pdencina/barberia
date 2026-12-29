// El agente en otros negocios (barbería sin cursos, manicure, kinesiología): responde con SUS datos y nunca con algo de Estudio Levels. npx tsx scripts/test-agente-otros-negocios.ts (VER=1 imprime)
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { respuestaMenuInstagram } from "../src/lib/agente/instagram";
import { textoMenu } from "../src/lib/agente/menu";
import { textoAceptaPromociones } from "../src/lib/agente/interesados";
import { crearManejadoresWebhook } from "../src/lib/agente/whatsapp-webhook";
const N: any = {
  manicure: { nombre: "Uñas Demo", dir: "Calle Rosa 10", serv: [["Manicure rusa", 18000, 60], ["Esmaltado permanente", 15000, 45], ["Pedicure spa", 22000, 60]], prof: ["Carla Soto", "Paz Lira"] },
  kine: { nombre: "Kine Demo", dir: "Av. Salud 200", serv: [["Evaluación kinesiológica", 25000, 45], ["Sesión de rehabilitación", 20000, 45]], prof: ["Tomás Rey"] },
  barberia: { nombre: "Barbería Demo", dir: "Calle Dos 22", serv: [["Corte", 12000, 30], ["Corte + Barba", 18000, 45]], prof: ["Beto Díaz", "Leo Mora"] },
};
const plata = (n: number) => new RegExp(n.toLocaleString("es-CL").replace(".", "\\."));
const ESPERA: Record<string, (d: any) => RegExp> = {
  precios: (d) => plata(d.serv[0][1]), info: (d) => plata(d.serv[0][1]), "2": (d) => plata(d.serv[0][1]), "donde quedan": (d) => new RegExp(d.dir.replace(".", "\\.")), "a que hora abren": () => /10:00 AM a 19:00 PM/, "quiero reservar": () => /tengo estas horas/, "tienen hora mañana?": () => /30 de diciembre/, "quiero cancelar mi hora": () => /No veo una hora/, "tienen estacionamiento?": () => /confirmarlo con el equipo/, "5": () => /No entendí/,
};
async function correr(k: string) {
  const d = N[k]; const datos: any = { negocio: { nombre: d.nombre, direccion: d.dir, telefono: null, linkReserva: `https://www.re-booking.cl/${k}` }, sucursales: [], horario: [0,1,2,3,4,5,6].map((dia) => ({ dia, cerrado: dia === 0, abre: "10:00", cierra: "19:00" })), servicios: d.serv.map(([nombre, precio, duracionMin]: any, i: number) => ({ id: "s" + i, nombre, precio, duracionMin })), profesionales: d.prof.map((nombre: string, i: number) => ({ id: "p" + i, nombre, duracionMin: 45, link: `https://www.re-booking.cl/${k}/${i}` })), personalizadas: [], botones: null };
  for (const t of ["Hola", "[m2]", "[m3]", "[m5]", "5", "2", "precios", "cuanto cuesta " + d.serv[0][0].toLowerCase(), "a que hora abren", "donde quedan", "quiero reservar", "tienen hora mañana?", "quiero cancelar mi hora", "quiero cambiar mi hora", "tienen estacionamiento?", "manicure", "hacen cursos?", "info", "cuales son los datos para transferir?"]) {
    let estado: any = null; const sent: string[] = []; const deps: any = { ahora: () => Date.UTC(2026, 11, 29, 15), conMenu: true, conCta: true, derivarAlTelefono: true, repo: { negocio: async () => ({ tenantId: "T", phoneNumberId: "1001", enabled: true }), admitir: async () => ({ repetido: false, historial: [], consecutivos: 0 }), terminar: async () => {}, baja: async () => false, guardarBaja: async () => {}, reclamarAviso: async () => true, referencia: async () => null, referenciaAlternativa: async () => null }, accion: async () => ({ motivo: "x" }), avisarAdministrador: async () => {}, responder: async (_a: any, _b: any, x: string) => { sent.push(x); }, responderLista: async (_a: any, _b: any, l: any) => { sent.push(l.cuerpo + " {" + l.filas.map((f: any) => f.title).join(" | ") + "}"); return { estado: "aceptado" }; }, datosDelNegocio: async () => datos, mensajesDelCliente: async () => [], horasLibres: async (_i: string, f: string) => ({ slots: ["11:00", "15:00", "17:00"].map((h) => `${f}T${h}:00`), cerrado: false, fueraDeVentana: false }), buscarCitas: async () => null, cancelarChat: () => ({ citas: async () => [], cancelar: async () => true }), consultas: { abrir: async () => true }, ia: async () => null, chat: { leerEstado: async () => estado, guardarEstado: async (_a: any, _b: any, e: any) => { estado = e; }, borrarEstado: async () => { estado = null; }, reservasFuturas: async () => 0, crearReserva: async () => ({ ok: true, citaId: "1" }), contar: async () => {} } };
    const h = crearManejadoresWebhook({ secretoFirma: "s", salHashes: "x", crearDependencias: () => deps }); const b = /^\[(.+)\]$/.exec(t);
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "1001" }, messages: [{ id: "m1", from: "56911112222", ...(b ? { type: "interactive", interactive: { type: "list_reply", list_reply: { id: b[1], title: "x" } } } : { type: "text", text: { body: t } }) }] } }] }] });
    await h.POST(new Request("https://t.invalid/w", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "s").update(body).digest("hex")}` } }));
    const r = sent.join(" ## "); if (process.env.VER) console.log(`${k} «${t}»\n${r}\n`);
    assert.ok(r.trim(), `${k} «${t}» sin respuesta`);
    const ajeno = r.replaceAll(d.nombre, "").replace(/https:\/\/www\.re-booking\.cl\/(?:barberia|manicure|kine)\S*/g, "");
    assert.ok(!/levels|looky|malebr|390\.000|malla|curso|puente alto/i.test(ajeno), `${k} «${t}» trae algo de Levels: ${r}`);
    if (k !== "barberia") assert.ok(!/barber|\bcortes?\b|barba|cejas|rizos/i.test(ajeno), `${k} «${t}» habla de barbería: ${r}`);
    if (k !== "manicure") assert.ok(!/manicure/i.test(ajeno), `${k} «${t}» habla de manicure: ${r}`);
    const pide = ESPERA[t]; if (pide) assert.match(r, pide(d), `${k} «${t}» :: ${r}`);
  }
}
(async () => {
  for (const k of Object.keys(N)) await correr(k);
  // Mismo cuidado en Instagram; y Levels sigue con su menú de siempre.
  const otro: any = { negocio: { nombre: "Kine Demo", direccion: "Av. Salud 200", telefono: null, linkReserva: "https://www.re-booking.cl/kine" }, horario: [], servicios: [{ nombre: "Sesión", precio: 20000, duracionMin: 45 }], profesionales: [], botones: null };
  for (const x of ["hola", "1", "2", "3", "4", "5"]) assert.ok(!/curso|manicure|levels|looky/i.test(JSON.stringify(respuestaMenuInstagram(x, otro))), x);
  assert.match(respuestaMenuInstagram("2", otro)!.texto!, /20\.000/);
  const levels = { ...otro, negocio: { ...otro.negocio, linkReserva: "https://www.re-booking.cl/estudiolevels/whatsapp" } };
  assert.match(textoMenu(levels, "saludo"), /2\. Quiero información del curso\.[\s\S]*5\. Manicure\./); assert.match(textoMenu({ ...otro, botones: [{ titulo: "Convenios", respuesta: "Isapres" }] }, "saludo"), /2\. Convenios\n3\. Otras preguntas/);
  assert.ok(!/Levels/.test(textoAceptaPromociones("Kine Demo"))); assert.match(textoAceptaPromociones("Kine Demo"), /de Kine Demo/);
  console.log("OK otros negocios");
})().catch((e) => { console.error(e); process.exitCode = 1; });
