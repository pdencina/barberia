// Inasistencias: aviso por WhatsApp (Meta simulado) y bloqueo de reservas, con base en memoria. Ejecutar: npx tsx scripts/test-inasistencias.ts
import { baseFalsa } from "./_base-falsa";
process.env.AGENTE_CONTACT_HASH_SALT = "sal-de-prueba"; process.env.WHATSAPP_API_VERSION = "v21.0"; process.env.WHATSAPP_ACCESS_TOKEN = "falso";
let fallas = 0; const ok = (c: unknown, m: string, x: unknown = "") => { console.log(`${c ? "OK   " : "FALLA"} ${m}${!c && x !== "" ? " -> " + JSON.stringify(x).slice(0, 300) : ""}`); if (!c) fallas++; };
const idToken = require.resolve("../src/lib/agente/token-meta"); require(idToken); require.cache[idToken]!.exports = { tokenDeNegocio: async () => "falso" };
const { avisarInasistencia } = require("../src/lib/aviso-inasistencia");
const { reservaBloqueada } = require("../src/lib/inasistencias");
const T = "t1", cita = (id: string, dia: string, cliente = "c1") => ({ id, tenant_id: T, client_id: cliente, status: "no_show", start_time: `${dia}T10:00:00+00:00`, no_show_notice_at: null });
const t: any = {
  tenants: [{ id: T, name: "Negocio Prueba", no_show_policy_since: "2026-12-31T00:00:00.000Z" }, { id: "t2", no_show_policy_since: null }],
  clients: [{ id: "c1", tenant_id: T, name: "martin prueba", phone: "+56911112222", phone9: "911112222", email: "m@x.cl" }, { id: "c2", tenant_id: T, name: "Otra Ficha", phone: "+56911112222", phone9: "911112222", email: null }],
  appointments: [cita("viejo", "2026-12-01"), cita("a1", "2026-12-31")], agent_chats: [], agent_contact_optouts: [],
  agent_whatsapp_settings: [{ tenant_id: T, enabled: true, phone_number_id: "123", registrar_chats: true }],
};
const enviados: any[] = []; let acepta = true;
const falso: any = async (_u: string, o: any) => { enviados.push(JSON.parse(o.body)); return { ok: acepta, status: acepta ? 200 : 400, json: async () => (acepta ? { messages: [{ id: "wamid.1" }] } : { error: {} }), text: async () => "" }; };
(async () => {
  const db = baseFalsa(t), deps = { fetch: falso };
  ok(!(await reservaBloqueada(db, T, { phone: "911112222" })), "con 1 inasistencia (la antigua no cuenta) puede reservar");
  let r = await avisarInasistencia(db, T, "a1", deps);
  ok(r?.estado === "enviado" && r.numero === 1 && !r.bloqueado, "primer aviso enviado", r);
  ok(enviados[0]?.template?.name === "inasistencia_aviso" && enviados[0].template.components[0].parameters[0].text === "Martin", "sin chat reciente usa la plantilla", enviados[0]);
  ok((await avisarInasistencia(db, T, "a1", deps))?.estado === "ya_enviado" && enviados.length === 1, "marcar dos veces no manda dos mensajes");
  t.appointments.push(cita("a2", "2027-01-05", "c2")); acepta = false;
  r = await avisarInasistencia(db, T, "a2", deps);
  ok(r?.estado === "manual" && r.bloqueado && r.waUrl?.startsWith("https://wa.me/56911112222?text=") && decodeURIComponent(r.waUrl).includes("bloqueadas"), "si Meta rechaza queda el enlace manual", r);
  ok(t.appointments.find((a: any) => a.id === "a2").no_show_notice_at === null, "y se puede reintentar");
  ok(await reservaBloqueada(db, T, { phone: "+56 9 1111 2222" }) && await reservaBloqueada(db, T, { email: "M@X.cl" }), "a la segunda queda bloqueado por celular y por correo");
  ok(!(await reservaBloqueada(db, T, { phone: "+56999999999" })) && !(await reservaBloqueada(db, "t2", { phone: "911112222" })), "otra persona y otro negocio no");
  for (const c of t.clients) c.no_show_unblocked_at = "2027-01-06T00:00:00.000Z";
  ok(!(await reservaBloqueada(db, T, { phone: "911112222" })), "«Permitir reservar» reinicia la cuenta");
  ok((await avisarInasistencia(db, "t2", "a1", deps)) === null, "política apagada: no se envía nada");
  if (fallas) process.exit(1);
})();
