import assert from "node:assert";
import { aceptaPromociones } from "../src/lib/agente/interesados";
import { elegirClientes, elegirDestinatarios, enviarMasivo } from "../src/lib/agente/envio-masivo";
import { hashContactoWhatsApp } from "../src/lib/agente/whatsapp-meta";

for (const t of ["quiero recibir promociones", "Si quiero promos", "me interesan las novedades", "promociones", "mándame ofertas"]) assert(aceptaPromociones(t), t);
for (const t of ["no quiero promociones", "cuanto cuesta el corte", "hola", "qué promociones tienen hoy en la tarde para el curso de barbería"]) assert(!aceptaPromociones(t), t);

const T = "t1", SAL = "sal";
const tablas: any = {
  agent_leads: [
    { id: "1", telefono: "56911111111", tema: "curso", acepta_promociones: true, no_contactar: false, ultimo_envio: null },
    { id: "2", telefono: "56922222222", tema: "curso", acepta_promociones: false, no_contactar: false, ultimo_envio: null },
    { id: "3", telefono: "56933333333", tema: "otro", acepta_promociones: true, no_contactar: true, ultimo_envio: null },
    { id: "4", telefono: "56944444444", tema: "curso", acepta_promociones: true, no_contactar: false, ultimo_envio: new Date().toISOString() },
    { id: "5", telefono: "56955555555", tema: "curso", acepta_promociones: true, no_contactar: false, ultimo_envio: null },
    { id: "6", telefono: "56966666666", tema: "barberia", acepta_promociones: true, no_contactar: false, ultimo_envio: null },
  ],
  agent_contact_optouts: [{ contact_hash: hashContactoWhatsApp(SAL, T, "56955555555") }],
};
const registro: any[] = [];
const db: any = { from: (t: string) => {
  const q: any = { _t: t };
  q.select = () => q; q.eq = () => q; q.order = () => q; q.range = () => Promise.resolve({ data: tablas[t] ?? [], error: null });
  q.then = (ok: any) => Promise.resolve({ data: tablas[t] ?? [], error: null }).then(ok);
  q.update = (c: any) => ({ eq: () => { registro.push(["update", c]); return Promise.resolve({ error: null }); } });
  q.insert = (r: any) => { registro.push(["insert", t, r]); return Promise.resolve({ error: null }); };
  return q;
} };
(async () => {
  const s = await elegirDestinatarios(db, T, SAL, null);
  assert.deepStrictEqual(s.destinatarios.map((d) => d.id), ["1", "6"], JSON.stringify(s));
  assert.deepStrictEqual(s.excluidos, { sinPermiso: 1, baja: 2, recientes: 1 });
  const soloCurso = await elegirDestinatarios(db, T, SAL, "curso");
  assert.deepStrictEqual(soloCurso.destinatarios.map((d) => d.id), ["1"]);
  const enviadosA: string[] = [];
  const meta: any = { fetch: async (_u: string, o: any) => { enviadosA.push(JSON.parse(o.body).to); return { status: 200, json: async () => ({ messages: [{ id: "wamid.X" + enviadosA.length }] }) }; }, token: "t", version: "v22.0", phone_number_id: "123" };
  const r = await enviarMasivo(db, { tenantId: T, plantilla: "promo_curso", idioma: "es", tema: null, destinatarios: s.destinatarios, meta, pausaMs: 0 });
  assert.deepStrictEqual(r, { enviados: 2, fallidos: 0, pendientes: 0 });
  assert.deepStrictEqual(enviadosA, ["56911111111", "56966666666"]);
  assert(registro.some((x) => x[0] === "insert" && x[1] === "agent_envios_masivos" && x[2].enviados === 2));
  const cli = (id: string, phone: string, ok = true, no = false) => ({ id, phone, marketing_consent: ok, do_not_contact: no });
  tablas.clients = [cli("a", "9 7777 7777"), cli("b", "+56977777777"), cli("c", "988888888", false), cli("d", "956955555555".slice(1)), cli("e", "911111111"), cli("f", "912121212", true, true), cli("g", "933333333"), cli("h", "913131313")];
  tablas.agent_masivo_enviados = [{ contact_hash: hashContactoWhatsApp(SAL, T, "56913131313"), enviado_at: new Date().toISOString() }];
  tablas.agent_leads[0].ultimo_envio = null;
  const c = await elegirClientes(db, T, SAL);
  assert.deepStrictEqual(c.destinatarios.map((d) => d.telefono), ["56977777777", "56911111111"], JSON.stringify(c));
  assert.deepStrictEqual(c.excluidos, { sinPermiso: 1, baja: 3, recientes: 1 });
  const marcados: string[] = [];
  const db2: any = { from: () => ({ upsert: (x: any) => { marcados.push(x.contact_hash); return Promise.resolve({ error: null }); }, insert: () => Promise.resolve({ error: null }) }) };
  await enviarMasivo(db2, { tenantId: T, plantilla: "promo", idioma: "es", tema: null, destinatarios: c.destinatarios, meta, pausaMs: 0, publico: "clientes", sal: SAL });
  assert.deepStrictEqual(marcados, ["56977777777", "56911111111"].map((t) => hashContactoWhatsApp(SAL, T, t)));
  console.log("OK envío masivo: solo con permiso, sin bajas, sin repetir, con historial.");
})();
