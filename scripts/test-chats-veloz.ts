// Ruta REAL de Mensajes con base en memoria: versión («igual» si nada cambió), modo liviano y que nunca salga lo de otro negocio. Ejecutar: npx tsx scripts/test-chats-veloz.ts
import { baseFalsa, type Tablas } from "./_base-falsa";
let fallas = 0; const ok = (c: unknown, m: string, x: unknown = "") => { console.log(`${c ? "OK   " : "FALLA"} ${m}${!c && x !== "" ? " -> " + JSON.stringify(x).slice(0, 400) : ""}`); if (!c) fallas++; };
const T = "t1", OTRO = "t2", H = (n: number) => String(n).repeat(16), hace = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const m = (id: number, t: string, c: number, direccion: string, texto: string, min: number, tel = `5691111000${c}`) => ({ id: `m${id}`, tenant_id: t, contact_hash: H(c), telefono: tel, direccion, tipo: "texto", texto, created_at: hace(min), canal: "whatsapp", usuario: null });
const t: Tablas = {
  tenants: [{ id: T, slug: "estudiolevels" }, { id: OTRO, slug: "otro" }],
  agent_whatsapp_settings: [{ tenant_id: T, registrar_chats: true, comprension: false, cerebro: true, seguimiento_reservas: true, seguimiento_curso: false }],
  agent_chats: [m(1, T, 1, "entrante", "Hola, quiero hora", 50), m(2, T, 1, "saliente", "Claro", 49), m(3, T, 2, "entrante", "¿Precio del curso?", 40), m(4, T, 2, "saliente", "[pausa]", 39), m(5, OTRO, 3, "entrante", "SECRETO AJENO", 10)],
  clients: [{ id: "k1", tenant_id: T, name: "Juan Prueba", phone: "+56911110001" }], profiles: [{ id: "p1", tenant_id: T, name: "Javier" }],
  appointments: [], agent_faq_custom: [{ tenant_id: T, titulo: "Dirección", respuesta: "En el centro", activo: true, orden: 1 }], agent_ad_entradas: [{ tenant_id: T, telefono: "56911110002", anuncio_id: "a1", titular: "Curso", tipo: "ad", llegada: hace(41) }],
  agent_admin_contacts: [], agent_consultas: [], agent_reminder_deliveries: [], agent_leads: [],
};
const poner = (ruta: string, x: any) => { const id = require.resolve(ruta), real = require(id); require.cache[id]!.exports = { ...real, ...x }; };
const { NextRequest, NextResponse } = require("next/server"); let permitido = true;
poner("../src/lib/supabase/server", { createAdminSupabase: () => baseFalsa(t) });
poner("../src/lib/agente/chats-acceso", { contextoChats: async () => (permitido ? { tenantId: T, userId: "u1", role: "admin" } : { error: NextResponse.json({ error: "No autorizado" }, { status: 403 }) }) });
const pedir = async (r: any, q = "") => { const x = await r.GET(new NextRequest("http://localhost/api/agente/chats" + q)); return { status: x.status, d: await x.json() }; };
(async () => {
  const ruta = require("../src/app/api/agente/chats/route");
  if (process.env.ANTES) { // comparar con la versión anterior de la ruta
    const antes = require(process.env.ANTES), sin = ({ version, ...d }: any) => d, j = (x: any) => JSON.stringify(Object.entries(x).sort());
    for (const q of ["", "?todo=1", `?contacto=${H(1)}`, `?contacto=${H(2)}`]) { const a = await pedir(antes, q), b = await pedir(ruta, q); ok(a.status === b.status && j(a.d) === j(sin(b.d)), `misma respuesta que antes: ${q || "lista"}`, [a.d, b.d]); }
  }
  const a = await pedir(ruta);
  ok(a.d.conversaciones.length === 2 && a.d.version, "lista con versión"); ok(!JSON.stringify(a.d).includes("SECRETO"), "nada de otro negocio en la lista");
  ok(a.d.conversaciones.find((c: any) => c.contacto === H(1)).cliente === "Juan Prueba", "nombre del cliente"); ok(a.d.conversaciones.find((c: any) => c.contacto === H(2)).pausado === true, "pausado");
  const b = await pedir(ruta, `?v=${a.d.version}`); ok(b.d.igual === true && !b.d.conversaciones, "sin cambios: respuesta mínima");
  t.agent_chats.push(m(6, T, 1, "entrante", "¿Sigues ahí?", 0)); const c = await pedir(ruta, `?v=${a.d.version}`); ok(!c.d.igual && c.d.conversaciones.length === 2, "llegó un mensaje: manda la lista");
  const s = await pedir(ruta, `?contacto=${H(1)}&solo=1`); ok(s.d.mensajes.length === 3 && !("ficha" in s.d) && s.d.mensajes[0].id === "m1", "modo liviano: solo mensajes, en orden");
  ok((await pedir(ruta, `?contacto=${H(1)}&solo=1&v=${s.d.version}`)).d.igual === true, "conversación sin cambios");
  ok((await pedir(ruta, `?contacto=${H(3)}`)).d.mensajes.length === 0 && (await pedir(ruta, `?contacto=${H(3)}&solo=1`)).d.mensajes.length === 0, "la conversación de otro negocio no se abre");
  ok((await pedir(ruta, "?contacto=zz")).status === 400, "contacto inválido");
  permitido = false; ok((await pedir(ruta)).status === 403 && (await pedir(ruta, `?contacto=${H(1)}&solo=1`)).status === 403, "sin permiso no entrega nada");
  if (fallas) process.exit(1);
})();
