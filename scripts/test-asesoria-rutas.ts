// Asesoría: permisos y flujo completo contra un servidor local y la base de PRUEBAS, con negocios y personas temporales que se borran al final.
// Uso: encender la app en el puerto 3100 SIN correo (RESEND_API_KEY= npx next dev -p 3100) y correr npx tsx scripts/test-asesoria-rutas.ts
import "./_solo-con-base";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const REF = "ucwrdmwtlesayjxmlbve", BASE = process.env.BASE_URL || "http://localhost:3100";
const NO_AUTH = { auth: { persistSession: false, autoRefreshToken: false } };
const env: Record<string, string> = {};
for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const url = env.NEXT_PUBLIC_SUPABASE_URL || "";
if (!url.includes(REF) || !/^http:\/\/localhost:\d+$/.test(BASE)) { console.error("PARADO: solo corre contra pruebas y un servidor local."); process.exit(2); }
const db = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, NO_AUTH);
let fallas = 0, bien = 0;
const ok = (n: string, c: boolean, d?: unknown) => { if (c) bien++; else fallas++; console.log(c ? "ok" : "FALLA", n, c ? "" : d ?? ""); };
const debe = async (n: string, q: PromiseLike<any>) => { const { data, error } = await q; if (error) throw new Error(`${n}: ${error.message}`); return data; };

const usuarios: string[] = [], negocios: string[] = [];
async function sesion(id: string, email: string) {
  const password = randomBytes(24).toString("hex");
  const { error } = await db.auth.admin.updateUserById(id, { password }); if (error) throw error;
  const { data, error: e } = await createClient(url, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, NO_AUTH).auth.signInWithPassword({ email, password });
  if (e || !data.session) throw new Error(`login: ${e?.message}`);
  return { cookie: `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(data.session))}`, token: data.session.access_token };
}
async function persona(rol: string, tenant: string | null) {
  const email = `asesoria-${randomUUID().slice(0, 8)}@example.invalid`;
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, password: randomBytes(24).toString("hex"), user_metadata: { name: `Simulado ${rol}` } });
  if (error || !data.user) throw new Error(error?.message);
  usuarios.push(data.user.id);
  await debe("perfil", db.from("profiles").upsert({ id: data.user.id, name: `Simulado ${rol}`, email, role: rol, tenant_id: tenant }));
  return { id: data.user.id, ...(await sesion(data.user.id, email)) };
}
async function negocio(n: string) { const d = await debe("negocio", db.from("tenants").insert({ name: `Asesoria sim ${n}`, slug: `asesoria-sim-${n}-${randomUUID().slice(0, 6)}`, plan: "basic", status: "active", admin_email: "sim@example.invalid", admin_name: "Simulado" }).select("id").single()); negocios.push(d.id); return d.id as string; }
async function pedir(metodo: string, ruta: string, cookie?: string, cuerpo?: unknown) {
  const form = cuerpo instanceof FormData;
  const r = await fetch(BASE + ruta, { method: metodo, redirect: "manual", headers: { ...(cookie ? { cookie } : {}), ...(cuerpo && !form ? { "content-type": "application/json" } : {}) }, body: cuerpo ? (form ? (cuerpo as FormData) : JSON.stringify(cuerpo)) : undefined });
  const texto = await r.text(); let d: any = null; try { d = JSON.parse(texto); } catch {}
  return { s: r.status, d, texto, ir: r.headers.get("location") || "" };
}

async function correr() {
  const [A, B, C] = await Promise.all(["a", "b", "c"].map(negocio));
  const [adminA, adminB, adminC, recep, pro, jefe] = await Promise.all([persona("admin", A), persona("admin", B), persona("admin", C), persona("receptionist", A), persona("barber", A), persona("super_admin", null)]);
  await debe("apagar", db.from("advisory_settings").update({ enabled: false, pilot_tenant_ids: [] }).eq("id", true));

  console.log("\n# Apagada y sin permiso");
  ok("apagada: el menú no la muestra", (await pedir("GET", "/api/asesoria/estado", adminA.cookie)).d?.enabled === false);
  ok("apagada: la API responde 403", (await pedir("GET", "/api/asesoria", adminA.cookie)).s === 403);
  for (const quien of [adminA, recep, pro]) ok("solo super admin configura", (await pedir("PATCH", "/api/superadmin/asesoria", quien.cookie, { activa: true })).s === 403);
  ok("super admin suma negocios de prueba", (await pedir("PATCH", "/api/superadmin/asesoria", jefe.cookie, { prueba: [A, B] })).s === 200);
  ok("prueba: A la ve", (await pedir("GET", "/api/asesoria/estado", adminA.cookie)).d?.enabled === true);
  ok("prueba: C no la ve", (await pedir("GET", "/api/asesoria", adminC.cookie)).s === 403);
  const revisar: [string, ReturnType<typeof pedir>, number][] = [];   // consultas independientes: van en paralelo
  for (const [n, q] of [["recepción", recep], ["profesional", pro]] as const) for (const [m, r] of [["GET", "/api/asesoria"], ["POST", "/api/asesoria"], ["GET", "/api/asesoria/horas"], ["POST", "/api/asesoria/citas"]]) revisar.push([`${n} no puede ${m} ${r}`, pedir(m, r, q.cookie, m === "POST" ? {} : undefined), 403]);
  for (const r of ["/api/asesoria", "/api/asesoria/horas", "/api/asesor", "/api/asesor/perfil", "/api/superadmin/asesoria", "/api/asesor/archivo/1", "/api/asesoria/archivo/1"]) revisar.push([`sin sesión ${r}`, pedir("GET", r), 401]);
  for (const q of [adminA, recep, jefe]) revisar.push(["nadie más entra al portal del consultor", pedir("GET", "/api/asesor", q.cookie), 403]);
  for (const [n, p, s] of revisar) { const x = await p; ok(n, x.s === s, x.s); }

  console.log("\n# Consultores");
  const crear = async (tipo: string) => {
    const correo = `asesoria-${randomUUID().slice(0, 8)}@example.invalid`;
    const r = await pedir("POST", "/api/superadmin/asesoria", jefe.cookie, { nombre: `Consultor ${tipo}`, correo, tipo });
    ok(`crear ${tipo}`, r.s === 201, r); usuarios.push(r.d.id);
    return { id: r.d.id as string, correo, ...(await sesion(r.d.id, correo)) };
  };
  const [contador, agente] = await Promise.all([crear("contador"), crear("agente")]);
  ok("correo repetido", (await pedir("POST", "/api/superadmin/asesoria", jefe.cookie, { nombre: "Otro", correo: contador.correo, tipo: "agente" })).s === 409);
  ok("tipo inventado", (await pedir("POST", "/api/superadmin/asesoria", jefe.cookie, { nombre: "Otro", correo: "a@example.invalid", tipo: "constructor" })).s === 400);
  const d = await pedir("GET", "/dashboard", contador.cookie); ok("el login lo lleva a su portal", d.s === 307 && d.ir.endsWith("/asesor"), d.ir);
  for (const r of ["/api/clients", "/api/dashboard", "/api/appointments", "/api/asesoria", "/api/superadmin/asesoria", `/api/clients?tenantId=${A}`, "/api/finanzas"]) ok(`consultor no entra a ${r}`, (await pedir("GET", r, contador.cookie)).s === 403);
  const nav = createClient(url, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { ...NO_AUTH, global: { headers: { Authorization: `Bearer ${contador.token}` } } });
  for (const tabla of ["advisory_cases", "advisory_messages", "advisors", "clients", "tenants", "appointments"]) { const r = await nav.from(tabla).select("*").limit(1); ok(`directo a la base: ${tabla} cerrada`, !!r.error || r.data!.length === 0, r.data); }
  const tramos = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start_time: "09:00", end_time: "18:00" }));
  ok("guardar horario", (await pedir("PUT", "/api/asesor/perfil", contador.cookie, { tramos, diasLibres: [], enlace: "https://meet.example.com/sala" })).s === 200);
  ok("guardar de nuevo no duplica", (await pedir("PUT", "/api/asesor/perfil", contador.cookie, { tramos, diasLibres: [], enlace: "https://meet.example.com/sala" })).s === 200 && (await pedir("GET", "/api/asesor/perfil", contador.cookie)).d.tramos.length === 7);
  ok("enlace peligroso", (await pedir("PUT", "/api/asesor/perfil", contador.cookie, { tramos, enlace: "javascript:alert(1)" })).s === 400);

  console.log("\n# Chat");
  const nueva = await pedir("POST", "/api/asesoria", adminA.cookie, { topic: "Declaración de renta", body: "Hola, tengo una duda con la renta" });
  ok("consulta nueva", nueva.s === 201, nueva); const caso = nueva.d.id as string;
  ok("tema inventado", (await pedir("POST", "/api/asesoria", adminA.cookie, { topic: "x", body: "Hola hola" })).s === 400);
  ok("otro negocio no la ve", (await pedir("GET", `/api/asesoria/${caso}`, adminB.cookie)).s === 404);
  ok("otro negocio no escribe en ella", (await pedir("POST", `/api/asesoria/${caso}`, adminB.cookie, { body: "intruso" })).s === 404);
  const portal = await pedir("GET", "/api/asesor", contador.cookie), fila = portal.d.consultas.find((x: any) => x.id === caso);
  ok("el consultor la ve con 1 sin leer", fila?.advisor_unread === 1 && fila.tenant.name.startsWith("Asesoria sim a"), fila);
  ok("queda en línea", (await pedir("GET", "/api/asesoria", adminA.cookie)).d.enLinea === true);
  const doc = new FormData(); doc.set("body", "Te mando el F29"); doc.set("file", new File([new Uint8Array([37, 80, 68, 70])], "f29 octubre.pdf"));
  ok("enviar documento", (await pedir("POST", `/api/asesoria/${caso}`, adminA.cookie, doc)).s === 201);
  const malo = new FormData(); malo.set("file", new File(["<script>"], "x.html"));
  ok("archivo no permitido", (await pedir("POST", `/api/asesoria/${caso}`, adminA.cookie, malo)).s === 400);
  const hilo = await pedir("GET", `/api/asesor/casos/${caso}`, contador.cookie), conArchivo = hilo.d.mensajes.find((m: any) => m.file_name);
  ok("el consultor lee los 2 mensajes", hilo.d.mensajes.length === 2 && !!conArchivo && !("file_path" in conArchivo));
  ok("abrir documento: consultor y dueño sí, otro negocio no", (await pedir("GET", `/api/asesor/archivo/${conArchivo.id}`, contador.cookie)).s === 307 && (await pedir("GET", `/api/asesoria/archivo/${conArchivo.id}`, adminA.cookie)).s === 307 && (await pedir("GET", `/api/asesoria/archivo/${conArchivo.id}`, adminB.cookie)).s === 404);
  ok("responder", (await pedir("POST", `/api/asesor/casos/${caso}`, contador.cookie, { body: "Hola, lo reviso" })).s === 201);
  ok("el menú del negocio muestra 1 sin leer", (await pedir("GET", "/api/asesoria/estado", adminA.cookie)).d.unread === 1);
  const suyo = await pedir("GET", `/api/asesoria/${caso}`, adminA.cookie);
  ok("al negocio no le llega el correo del consultor", !suyo.texto.includes("@") && suyo.d.mensajes.at(-1).sender_name === "Consultor contador");
  ok("al leer queda en 0", (await pedir("GET", "/api/asesoria/estado", adminA.cookie)).d.unread === 0);
  ok("solo lo nuevo", (await pedir("GET", `/api/asesoria/${caso}?desde=${suyo.d.mensajes.at(-1).id}`, adminA.cookie)).d.mensajes.length === 0);
  ok("notas y etapa", (await pedir("PATCH", `/api/asesor/casos/${caso}`, contador.cookie, { stage: "cliente", notes: "privado-xyz" })).s === 200);
  ok("las notas nunca llegan al negocio", !(await pedir("GET", "/api/asesoria", adminA.cookie)).texto.includes("privado-xyz") && !(await pedir("GET", `/api/asesoria/${caso}`, adminA.cookie)).texto.includes("privado-xyz"));

  console.log("\n# Reuniones");
  const horas = (await pedir("GET", "/api/asesoria/horas", adminA.cookie)).d.horas as string[]; ok("hay horas", horas.length > 50, horas.length);
  const ficha = { necesidad: "Me llegó un aviso del SII y no sé cómo responder", situacion: "SpA", contador: "No, lo veo yo", preguntas: ["¿Debo pagar multa?"] };
  const reserva = (starts_at: string, mas = {}) => ({ topic: "Impuestos y formulario 29", ficha, starts_at, mode: "video", phone: "+56 9 1234 5678", ...mas });
  ok("sin ficha no reserva", (await pedir("POST", "/api/asesoria/citas", adminA.cookie, reserva(horas[9], { ficha: {} }))).s === 400);
  ok("hora inventada", (await pedir("POST", "/api/asesoria/citas", adminA.cookie, reserva("2020-01-01T10:00:00Z"))).s === 409);
  ok("no puede reservar en la consulta de otro", (await pedir("POST", "/api/asesoria/citas", adminB.cookie, reserva(horas[9], { case_id: caso }))).s === 404);
  const [r1, r2] = await Promise.all([pedir("POST", "/api/asesoria/citas", adminA.cookie, reserva(horas[9])), pedir("POST", "/api/asesoria/citas", adminB.cookie, reserva(horas[9]))]);
  ok("dos negocios a la vez, misma hora: gana uno", [r1.s, r2.s].sort().join() === "201,409", [r1, r2]);
  const [gano, cookie, otro] = r1.s === 201 ? [r1, adminA.cookie, adminB.cookie] : [r2, adminB.cookie, adminA.cookie];
  ok("el que perdió no deja una consulta vacía", ((await db.from("advisory_cases").select("id").in("tenant_id", [A, B])).data || []).length === 2);
  ok("una reunión pendiente por negocio", (await pedir("POST", "/api/asesoria/citas", cookie, reserva(horas[12]))).s === 409);
  ok("la hora desaparece", !(await pedir("GET", "/api/asesoria/horas", adminA.cookie)).d.horas.includes(horas[9]));
  const cita = (await pedir("GET", "/api/asesor", contador.cookie)).d.citas.find((x: any) => x.id === gano.d.id);
  ok("el consultor ve la ficha y su sala", cita?.intake.preguntas[0] === "¿Debo pagar multa?" && cita.link === "https://meet.example.com/sala", cita);
  ok("no se marca realizada antes de tiempo", (await pedir("PATCH", "/api/asesor/citas", contador.cookie, { id: gano.d.id, status: "realizada" })).s === 409);
  ok("otro negocio no la cancela", (await pedir("PATCH", "/api/asesoria/citas", otro, { id: gano.d.id })).s === 409);
  ok("cancelar libera la hora", (await pedir("PATCH", "/api/asesoria/citas", cookie, { id: gano.d.id })).s === 200 && (await pedir("GET", "/api/asesoria/horas", adminA.cookie)).d.horas.includes(horas[9]));
  const r3 = await pedir("POST", "/api/asesoria/citas", cookie, reserva(horas[9])); ok("se puede volver a tomar", r3.s === 201, r3);
  await debe("al pasado", db.from("advisory_meetings").update({ starts_at: "2026-12-01T13:00:00Z", ends_at: "2026-12-01T13:20:00Z" }).eq("id", r3.d.id));
  ok("marcar realizada", (await pedir("PATCH", "/api/asesor/citas", agente.cookie, { id: r3.d.id, status: "realizada" })).s === 200);
  const res = (await pedir("GET", "/api/superadmin/asesoria", jefe.cookie)).d.resultados;
  ok("resultados del super admin", res.realizadas === 1 && res.clientes === 1 && res.consultas === 3 && res.respuestaMin !== null, res);

  console.log("\n# Desactivar");
  ok("desactivar consultor", (await pedir("PATCH", "/api/superadmin/asesoria", jefe.cookie, { id: contador.id, activo: false })).s === 200);
  ok("pierde el acceso al instante", (await pedir("GET", "/api/asesor", contador.cookie)).s === 403);
  const pag = await pedir("GET", "/asesor", contador.cookie); ok("ve el aviso, sin ciclo de redirecciones", pag.s === 200 && pag.texto.includes("Tu acceso está desactivado"), pag.s);
  ok("sin consultores con horario no hay horas", (await pedir("GET", "/api/asesoria/horas", adminA.cookie)).d.horas.length === 0);
}

(async () => {
  const antes = await debe("config", db.from("advisory_settings").select("enabled, pilot_tenant_ids").single());
  try { await correr(); } catch (e) { fallas++; console.error("ERROR", e); } finally {
    const { data: casos } = await db.from("advisory_cases").select("id").in("tenant_id", negocios);
    for (const c of casos || []) { const { data: fs } = await db.storage.from("advisory-files").list(c.id); if (fs?.length) await db.storage.from("advisory-files").remove(fs.map((f) => `${c.id}/${f.name}`)); }
    await db.from("advisory_settings").update(antes).eq("id", true);
    if (negocios.length) await db.from("advisory_cases").delete().in("tenant_id", negocios);
    await Promise.all(usuarios.map(async (id) => { await db.from("profiles").delete().eq("id", id); await db.auth.admin.deleteUser(id); }));
    if (negocios.length) { const { error } = await db.from("tenants").delete().in("id", negocios); if (error) console.log("OJO: quedaron negocios simulados:", error.message); }
  }
  console.log(`\n${bien} ok, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
