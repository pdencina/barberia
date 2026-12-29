// Ejecuta (y deshace) lo que la persona confirmó. Los datos salen de la propuesta guardada en el servidor, nunca del navegador ni de la IA.
// Usa las MISMAS rutas que las pantallas (rutas inyectadas): mismos choques, avisos y correos. Antes, revisa otra vez rol, negocio y que nada haya cambiado.
import type { RolOti } from "./herramientas";
import { sello } from "./propuestas";

export type Llamada = (metodo: "GET" | "POST" | "PATCH" | "DELETE", url: string, cuerpo?: unknown) => Promise<{ status: number; d: any }>;
export interface Rutas { citas: Llamada; cita: (id: string) => Llamada; clientes: Llamada; bloqueos: Llamada; diaExtra: Llamada; notas: Llamada }
export interface Quien { sb: any; tenantId: string; userId: string; rol: RolOti; rutas: Rutas }
export interface Accion { herramienta: string; datos: any; previo?: any }
export type Hecho = { ok: true; texto: string; previo: any; seDeshace: boolean; evento?: "bloqueos" | "notas" | "citas" } | { ok: false; error: string; previo?: any };

const bien = (r: { status: number }) => r.status >= 200 && r.status < 300;
const mal = (error: string, previo?: any): Hecho => ({ ok: false, error, ...(previo ? { previo } : {}) });
const porque = (r: { d: any }, base: string) => (typeof r.d?.error === "string" && r.d.error.length < 200 ? r.d.error : base);
const mismaHora = (a: unknown, b: unknown) => Date.parse(String(a)) === Date.parse(String(b));

async function equipoOk(q: Quien, ids: string[]): Promise<boolean> {
  if (!ids.length || (q.rol === "barber" && ids.some((i) => i !== q.userId))) return false;
  const unicos = Array.from(new Set(ids));
  const { data } = await q.sb.from("profiles").select("id").eq("tenant_id", q.tenantId).in("id", unicos);
  return ((data as any[]) || []).length === unicos.length;
}
async function citaVigente(q: Quien, id: string): Promise<any | null> {
  const { data } = await q.sb.from("appointments").select("id, tenant_id, barber_id, date, start_time, end_time, status").eq("id", id).eq("tenant_id", q.tenantId).maybeSingle();
  return !data || (q.rol === "barber" && data.barber_id !== q.userId) ? null : data;
}

export async function ejecutar(q: Quien, a: Accion): Promise<Hecho> {
  const d = a.datos || {};
  if (a.herramienta === "agendar_cita") {
    if (!(await equipoOk(q, [d.barberId]))) return mal("No tienes permiso para agendarle a ese profesional.");
    const { data: sv } = await q.sb.from("services").select("id").eq("tenant_id", q.tenantId).in("id", d.serviceIds);
    if (((sv as any[]) || []).length !== d.serviceIds.length) return mal("Alguno de los servicios ya no existe.");
    let clientId = d.clientId;
    if (d.clienteNuevo) {
      const r = await q.rutas.clientes("POST", "/api/clients", { ...d.clienteNuevo, tenantId: q.tenantId });
      if (!bien(r) || !r.d?.id) return mal(porque(r, "No pude crear la ficha del cliente."));
      clientId = r.d.id;
    } else {
      const { data: cl } = await q.sb.from("clients").select("id").eq("id", clientId).eq("tenant_id", q.tenantId).maybeSingle();
      if (!cl) return mal("No encontré la ficha del cliente.");
    }
    const r = await q.rutas.citas("POST", "/api/appointments", { clientId, barberId: d.barberId, date: d.date, startTime: sello(d.date, d.hora), serviceIds: d.serviceIds });
    if (!bien(r) || !r.d?.id) return mal(`${porque(r, "No pude agendar la cita.")}${d.clienteNuevo ? " La ficha del cliente sí quedó creada." : ""}`);
    return { ok: true, texto: "Listo, la cita quedó agendada.", previo: { citaId: r.d.id, start_time: r.d.start_time }, seDeshace: true, evento: "citas" };
  }
  if (["mover_cita", "cancelar_cita", "marcar_no_llego"].includes(a.herramienta)) {
    const c = await citaVigente(q, d.citaId);
    if (!c) return mal("No encontré esa cita o no tienes permiso para cambiarla.");
    if (c.status !== d.esperado?.status || c.barber_id !== d.esperado?.barber_id || !mismaHora(c.start_time, d.esperado?.start_time)) return mal("Alguien cambió esa cita mientras conversábamos, así que no la toqué. Pídemelo de nuevo.");
    const previo = { citaId: c.id, barber_id: c.barber_id, date: c.date, start_time: c.start_time, end_time: c.end_time, status: c.status };
    const ruta = q.rutas.cita(c.id), url = `/api/appointments/${c.id}`;
    if (a.herramienta === "mover_cita") {
      if (!(await equipoOk(q, [d.barberId]))) return mal("No tienes permiso para pasarla a ese profesional.");
      const ini = sello(d.date, d.hora), fin = new Date(Date.parse(ini) + d.duracion * 60000).toISOString();
      const r = await ruta("PATCH", url, { date: d.date, start_time: ini, end_time: fin, ...(d.barberId !== c.barber_id ? { barber_id: d.barberId } : {}) });
      return bien(r) ? { ok: true, texto: "Listo, moví la cita.", previo: { ...previo, quedo: { start_time: ini, barber_id: d.barberId, status: c.status } }, seDeshace: true, evento: "citas" } : mal(porque(r, "No pude mover la cita."));
    }
    const status = a.herramienta === "cancelar_cita" ? "cancelled" : "no_show";
    const r = await ruta("PATCH", url, status === "cancelled" ? { status, cancel_reason: d.motivo, cancel_note: d.nota } : { status });
    return bien(r) ? { ok: true, texto: status === "cancelled" ? "Listo, cancelé la cita. Avísale a la persona." : "Listo, quedó marcada como «No llegó».", previo: { ...previo, quedo: { start_time: c.start_time, barber_id: c.barber_id, status } }, seDeshace: true, evento: "citas" } : mal(porque(r, "No pude cambiar la cita."));
  }
  if (a.herramienta === "bloquear_agenda") {
    if (!(await equipoOk(q, d.barberIds))) return mal("No tienes permiso para cerrar esa agenda.");
    const hechos: { id?: string; seriesId?: string; barberId: string }[] = []; let fallas = 0;
    for (const barberId of d.barberIds as string[]) {
      const r = await q.rutas.bloqueos("POST", "/api/barber/blocks", { barberId, date: d.desde, allDay: !d.horaInicio, startTime: d.horaInicio, endTime: d.horaFin, reason: d.motivo, ...(d.hasta > d.desde ? { repeat: { freq: "daily", until: d.hasta } } : {}) }).catch(() => ({ status: 500, d: {} }));
      if (bien(r)) hechos.push({ barberId, ...(r.d?.seriesId ? { seriesId: r.d.seriesId } : { id: r.d?.id }) }); else fallas++;
    }
    if (!hechos.length) return mal("No pude cerrar la agenda. Intenta de nuevo.");
    return { ok: true, texto: `Listo, ${hechos.length === 1 ? "cerré la agenda" : `cerré la agenda de ${hechos.length} profesionales`}.${fallas ? ` Con ${fallas} no pude: revísalo en el Calendario.` : ""}`, previo: { hechos }, seDeshace: true, evento: "bloqueos" };
  }
  if (a.herramienta === "quitar_bloqueo") {
    const { data } = await q.sb.from("barber_blocks").select("*").in("id", d.ids);
    const filas = ((data as any[]) || []).filter((b) => !b.hold_ref);
    if (filas.length !== d.ids.length) return mal("Alguno de esos bloqueos ya no existe. No quité nada.");
    if (!(await equipoOk(q, filas.map((b) => b.barber_id)))) return mal("No tienes permiso para quitar esos bloqueos.");
    let n = 0;
    for (const b of filas) if (bien(await q.rutas.bloqueos("DELETE", `/api/barber/blocks?id=${b.id}`).catch(() => ({ status: 500, d: {} })))) n++;
    if (!n) return mal("No pude quitar los bloqueos.");
    return { ok: true, texto: `Listo, quité ${n === 1 ? "el bloqueo" : `${n} bloqueos`}.${n < filas.length ? ` Con ${filas.length - n} no pude.` : ""}`, previo: { filas }, seDeshace: true, evento: "bloqueos" };
  }
  if (a.herramienta === "abrir_dia_extra") {
    if (!(await equipoOk(q, d.barberIds))) return mal("No tienes permiso para cambiar ese horario.");
    const r = await q.rutas.diaExtra("POST", "/api/oti/dia-extra", { date: d.date, barberIds: d.barberIds, desde: d.desde, hasta: d.hasta });
    return bien(r) ? { ok: true, texto: "Listo, ese día ya se puede reservar.", previo: { date: d.date, previo: r.d?.previo }, seDeshace: true, evento: "bloqueos" } : mal(porque(r, "No pude abrir el día."));
  }
  if (a.herramienta === "crear_nota") {
    if (q.rol !== "admin" && q.rol !== "super_admin") return mal("Las notas son solo del administrador.");
    const r = await q.rutas.notas("POST", "/api/notas", { texto: d.texto, dia: d.dia, fuente: "oti" });
    return bien(r) && r.d?.nota?.id ? { ok: true, texto: "Listo, dejé la nota en tu Dashboard.", previo: { notaId: r.d.nota.id }, seDeshace: true, evento: "notas" } : mal(porque(r, "No pude guardar la nota."));
  }
  return mal("No sé hacer eso.");
}

export async function deshacer(q: Quien, a: Accion): Promise<{ ok: boolean; texto: string }> {
  const p = a.previo || {}, no = (texto: string) => ({ ok: false, texto }), si = (texto: string) => ({ ok: true, texto });
  if (a.herramienta === "agendar_cita") {
    const c = await citaVigente(q, p.citaId);
    if (!c || !["scheduled", "confirmed"].includes(c.status) || !mismaHora(c.start_time, p.start_time)) return no("Esa cita ya cambió después, así que no la toqué. Revísala en el Calendario.");
    const r = await q.rutas.cita(c.id)("PATCH", `/api/appointments/${c.id}`, { status: "cancelled", cancel_reason: "error" });
    return bien(r) ? si("Deshecho: la cita quedó cancelada. Si a la persona le llegó el correo de confirmación, avísale.") : no(porque(r, "No pude deshacerlo."));
  }
  if (["mover_cita", "cancelar_cita", "marcar_no_llego"].includes(a.herramienta)) {
    const c = await citaVigente(q, p.citaId);
    if (!c || c.status !== p.quedo?.status || c.barber_id !== p.quedo?.barber_id || !mismaHora(c.start_time, p.quedo?.start_time)) return no("Esa cita ya cambió después, así que no la toqué. Revísala en el Calendario.");
    // La ruta revisa que el horario siga libre; si alguien lo tomó, no se deshace.
    const cuerpo = { date: p.date, start_time: new Date(p.start_time).toISOString(), end_time: new Date(p.end_time).toISOString(), ...(c.barber_id !== p.barber_id ? { barber_id: p.barber_id } : {}), ...(a.herramienta !== "mover_cita" ? { status: p.status } : {}) };
    const r = await q.rutas.cita(c.id)("PATCH", `/api/appointments/${c.id}`, cuerpo);
    if (!bien(r)) return no(porque(r, "No pude deshacerlo."));
    if (a.herramienta !== "mover_cita") await q.sb.from("appointments").update({ cancelled_by: null, cancel_reason: null, cancelled_at: null, cancel_note: null, cancelled_by_user: null, cancel_channel: null }).eq("id", c.id).eq("tenant_id", q.tenantId);
    return si(a.herramienta === "mover_cita" ? "Deshecho: la cita volvió a como estaba. Si la persona tiene correo, le llega otro aviso con la hora de antes." : "Deshecho: la cita está activa de nuevo.");
  }
  if (a.herramienta === "bloquear_agenda") {
    let n = 0; const hechos = (p.hechos || []) as any[];
    for (const h of hechos) {
      let id = h.id;
      if (h.seriesId) { const { data } = await q.sb.from("barber_blocks").select("id").eq("series_id", h.seriesId).eq("barber_id", h.barberId).limit(1).maybeSingle(); id = data?.id; }
      if (id && bien(await q.rutas.bloqueos("DELETE", `/api/barber/blocks?id=${id}${h.seriesId ? "&scope=series" : ""}`))) n++;
    }
    return n === hechos.length && n > 0 ? si("Deshecho: la agenda quedó abierta como antes.") : no("No pude deshacerlo completo. Revisa el Calendario.");
  }
  if (a.herramienta === "quitar_bloqueo") {
    const filas = (p.filas || []) as any[];
    if (!filas.length || !(await equipoOk(q, filas.map((f) => f.barber_id)))) return no("No pude deshacerlo.");
    const { error } = await q.sb.from("barber_blocks").upsert(filas, { onConflict: "id", ignoreDuplicates: true });
    return error ? no("No pude devolver los bloqueos.") : si("Deshecho: los bloqueos volvieron.");
  }
  if (a.herramienta === "abrir_dia_extra") {
    const r = await q.rutas.diaExtra("POST", "/api/oti/dia-extra", { date: p.date, accion: "restaurar", previo: p.previo });
    return bien(r) ? si("Deshecho: ese día quedó como estaba.") : no(porque(r, "No pude deshacerlo."));
  }
  if (a.herramienta === "crear_nota") {
    const r = await q.rutas.notas("DELETE", `/api/notas?id=${p.notaId}`);
    return bien(r) ? si("Deshecho: borré la nota.") : no(porque(r, "No pude deshacerlo."));
  }
  return no("Eso no se puede deshacer.");
}
