// Recordatorio del curso (apagado por defecto): a quién sí, a quién nunca, y una sola vez. npx tsx scripts/test-agente-seguimiento-curso.ts
import assert from "node:assert/strict";
import { correspondeSeguimientoCurso, enviarSeguimientosCurso, SEGUIMIENTO_CURSO } from "../src/lib/agente/seguimiento-curso";
import { MARCA_PAUSA } from "../src/lib/agente/pausa";

const AHORA = Date.UTC(2026, 11, 29, 20), hace = (h: number) => new Date(AHORA - h * 3600000).toISOString(); // 17:00 en Chile
const e = (texto: string, h: number) => ({ direccion: "entrante", texto, created_at: hace(h) }), s = (texto: string, h: number) => ({ direccion: "saliente", texto, created_at: hace(h) });
const INFO = "Hola, quiero información sobre el curso de barbería", RES = "🎓 *CURSO DE BARBERÍA INICIAL*";
const si = (...ms: any[]) => correspondeSeguimientoCurso(ms.sort((a, b) => b.created_at.localeCompare(a.created_at)), AHORA);
assert.ok(si(e(INFO, 5), s(RES, 5)), "pidió información y no siguió");
assert.ok(si(e(INFO, 30), s(RES, 30), e("valor y formas de pago del curso de barbería", 6)));
for (const [t, ms] of [
  ["muy pronto", [e(INFO, 2)]], ["fuera de las 24 h", [e(INFO, 21)]], ["se despidió", [e(INFO, 6), e("ok gracias", 5)]], ["no le interesa", [e(INFO, 6), e("no gracias, por ahora no el curso", 5)]],
  ["ya quiere su cupo", [e(INFO, 6), e("quiero reservar mi cupo del curso de barbería", 5)]], ["pidió la cuenta", [e(INFO, 6), e("quiero transferir el abono del curso", 5)]], ["mandó comprobante", [e(INFO, 6), e("[imagen:123]", 5)]],
  ["pidió una persona", [e(INFO, 6), e("quiero hablar con el equipo por el curso de barbería", 5)]], ["ya se le recordó", [e(INFO, 5), s(SEGUIMIENTO_CURSO.texto, 4)]], ["lo atiende una persona", [e(INFO, 5), s("[manual] hola", 4)]],
  ["chat pausado", [e(INFO, 5), s(MARCA_PAUSA, 4)]], ["venía por un corte", [e("tienen hora para hoy?", 5)]], ["cambió a pedir hora", [e(INFO, 6), e("quiero una hora para cortarme", 5)]], ["sin mensajes", []],
] as [string, any[]][]) assert.equal(si(...ms), false, t);
assert.ok(SEGUIMIENTO_CURSO.lista.filas.length === 3 && SEGUIMIENTO_CURSO.lista.filas.every((f) => f.title.length <= 20)); assert.ok(!/cupos? (?:quedan|disponib)|últim|descuento|hoy solo/i.test(SEGUIMIENTO_CURSO.texto));

function base(o: any = {}) {
  const marcados = new Set<string>(), guardados: any[] = [];
  const db: any = { from(tabla: string) {
    let op = "select", cambios: any; const f: Record<string, any> = {};
    const c: any = { select: () => c, eq: (k: string, v: any) => { f[k] = v; return c; }, is: (k: string, v: any) => { f[k] = v; return c; }, gte: () => c, lte: () => c, order: () => c, limit: () => c, maybeSingle: () => c,
      update: (v: any) => { op = "update"; cambios = v; return c; }, insert: (v: any) => { op = "insert"; guardados.push([tabla, v]); return c; },
      then: (ok: any) => ok(tabla === "agent_whatsapp_settings" ? (f.seguimiento_curso ? (o.sinMigracion ? { error: { code: "42703" }, data: null } : { data: o.apagado ? [] : [{ tenant_id: "T", phone_number_id: "1001", phone_number_id_2: o.dos ?? null }], error: null }) : { data: { registrar_chats: true }, error: null })
        : tabla === "agent_leads" ? (op === "update" ? (marcados.has(f.telefono) ? { data: [], error: null } : (assert.ok(cambios.seguimiento_curso_at), marcados.add(f.telefono), { data: [{ telefono: f.telefono }], error: null })) : { data: [{ telefono: "56911112222" }], error: null })
        : tabla === "agent_chats" ? { data: [{ ...e(INFO, 5), contact_hash: "h", canal: o.canal ?? "whatsapp" }], error: null }
        : tabla === "agent_contact_optouts" ? { data: o.baja ? { id: 1 } : null, error: null } : tabla === "agent_consultas" ? { data: o.abierta ? [{ id: 1 }] : [], error: null } : { data: null, error: null }) };
    return c; } };
  return { db, guardados };
}
async function main() {
  process.env.WHATSAPP_API_VERSION = "v21.0"; process.env.WHATSAPP_TOKEN ??= "t"; process.env.WHATSAPP_ACCESS_TOKEN ??= "t";
  const pedidos: any[] = []; (globalThis as any).fetch = async (_u: any, o: any) => { pedidos.push(JSON.parse(o.body)); return new Response(JSON.stringify({ messages: [{ id: "wamid.HBgLNTY5" }] }), { status: 200 }); };
  for (const o of [{ apagado: true }, { sinMigracion: true }, { dos: "2" }, { canal: "instagram" }, { baja: true }, { abierta: true }]) { assert.equal(await enviarSeguimientosCurso(base(o).db, AHORA), 0, JSON.stringify(o)); }
  assert.equal(await enviarSeguimientosCurso(base().db, Date.UTC(2026, 11, 30, 2)), 0, "de noche no"); assert.equal(pedidos.length, 0);
  const b = base(); const n = await enviarSeguimientosCurso(b.db, AHORA), otra = await enviarSeguimientosCurso(b.db, AHORA);
  assert.ok(n <= 1 && otra === 0, "nunca dos veces"); assert.ok(pedidos.length <= 1); if (pedidos.length) assert.deepEqual(pedidos[0].interactive.action.buttons.map((x: any) => x.reply.id), ["c_cupo", "c_mas", "c_nogracias"]);
  console.log(`OK seguimiento del curso (envíos simulados: ${pedidos.length})`);
}
main().catch((x) => { console.error(x); process.exitCode = 1; });
