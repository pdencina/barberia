import assert from "node:assert/strict";
import { registrarInteresado, temaDe } from "../src/lib/agente/interesados";

function bd() {
  const leads: any[] = [];
  const tabla = (n: string) => {
    let filtros: Record<string, unknown> = {}; let op: "sel" | "ins" | "upd" = "sel"; let datos: any = null;
    const q: any = {
      select: () => q, eq: (k: string, v: unknown) => { filtros[k] = v; return q; },
      insert: (d: any) => { leads.push({ id: `id${leads.length}`, mensajes: 1, tema: "otro", ...d }); return Promise.resolve({ error: null }); },
      update: (d: any) => { op = "upd"; datos = d; return q; },
      maybeSingle: () => Promise.resolve({ data: leads.find((l) => l.tenant_id === filtros.tenant_id && l.telefono === filtros.telefono) ?? null, error: null }),
      then: (ok: any) => { if (n === "agent_admin_contacts") return ok({ data: [{ telefono: "56900000000" }], error: null }); if (op === "upd") { const l = leads.find((x) => x.id === filtros.id); Object.assign(l, datos); } return ok({ data: [], error: null }); },
    };
    return q;
  };
  return { db: { from: tabla }, leads };
}
(async () => {
  assert.equal(temaDe("info del curso de barbería"), "curso"); assert.equal(temaDe("quiero una hora para corte"), "barberia"); assert.equal(temaDe("hola"), "otro");
  const { db, leads } = bd();
  await registrarInteresado(db, { tenantId: "t", telefono: "56912345678", texto: "Hola, info del curso" });
  assert.equal(leads.length, 1); assert.equal(leads[0].tema, "curso"); assert.equal(leads[0].primer_mensaje, "Hola, info del curso");
  await registrarInteresado(db, { tenantId: "t", telefono: "56912345678", texto: "cuanto vale" });
  assert.equal(leads.length, 1); assert.equal(leads[0].mensajes, 2);
  await registrarInteresado(db, { tenantId: "t", telefono: "56900000000", texto: "hola" });
  assert.equal(leads.length, 1, "el número del administrador no es interesado");
  await registrarInteresado(db, { tenantId: "t", telefono: "56911111111", texto: "[imagen:12345678]" });
  assert.equal(leads[1].primer_mensaje, null); assert.equal(leads[1].tema, "otro");
  await registrarInteresado({ from: () => { throw new Error("sin tabla"); } }, { tenantId: "t", telefono: "56912345678", texto: "x" });
  console.log("OK interesados: guarda, cuenta, excluye administradores y no rompe sin tabla.");
})();
