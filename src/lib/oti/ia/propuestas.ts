// Herramientas que CAMBIAN algo: aquí solo se revisa y se arma la propuesta (qué se hará, en palabras). Nada se guarda en la agenda.
import { parseWallClock } from "@/lib/wallclock";
import { isSlotFull } from "@/lib/capacity";
import { errorMotivoEquipo, etiquetaMotivo, limpiarNota } from "@/lib/cancel-reasons";
import { etiquetaFecha, MAX_DIAS_BLOQUEO } from "../bloqueo";
import { validarNota } from "../notas";
import { profesionalEditable, servicio, type Ctx, type Miembro, type Servicio } from "./contexto";
import { COLS_CITA, ESTADO, horaDe, nombreEquipo, nombreSeguro, serviciosDe, uno } from "./lecturas";

export interface Propuesta { herramienta: string; datos: Record<string, any>; titulo: string; detalle: string[]; avisos: string[]; riesgo: "normal" | "alto"; boton: string }
export type ResultadoPropuesta = { ok: true; propuesta: Propuesta } | { ok: false; error: string };

const mal = (error: string): ResultadoPropuesta => ({ ok: false, error });
const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const correoOk = (e: unknown) => /^\S+@\S+\.\S+$/.test(String(e ?? "").trim());
const ACTIVAS = ["scheduled", "confirmed"];
export const sello = (fecha: string, hora: string) => `${fecha}T${hora}:00.000Z`; // hora de Chile escrita como UTC, igual que el resto del sistema

async function leerCita(c: Ctx, ref: unknown): Promise<{ ok: true; a: any } | { ok: false; error: string }> {
  const id = c.refs.leer("C", ref);
  if (!id) return { ok: false, error: "Esa referencia de cita no existe en esta conversación: búscala primero con ver_agenda o buscar_cliente." };
  const { data, error } = await c.sb.from("appointments").select(COLS_CITA).eq("id", id).eq("tenant_id", c.tenantId).maybeSingle();
  if (error || !data) return { ok: false, error: "No se encontró la cita." };
  if (c.rol === "barber" && data.barber_id !== c.userId) return { ok: false, error: "Con esta cuenta solo se pueden cambiar las citas propias." };
  return { ok: true, a: data };
}
const queCita = (c: Ctx, a: any) => `${nombreSeguro(uno(a.client)?.name) || "Cliente sin nombre"} · ${etiquetaFecha(a.date)} a las ${horaDe(a.start_time)} con ${nombreEquipo(c, a.barber_id)}`;

/** ¿Se puede poner ahí? Encima de otra cita: no. Fuera del horario o bloqueado: se avisa y decide la persona. */
async function revisarHora(c: Ctx, barberId: string, fecha: string, hora: string, duracion: number, excepto?: string): Promise<{ error?: string; aviso?: string }> {
  const ini = parseWallClock(sello(fecha, hora)), fin = new Date(ini.getTime() + Math.max(5, duracion) * 60000);
  const libres = await c.libres(barberId, fecha, duracion, excepto).catch(() => null);
  if (await isSlotFull(c.sb, barberId, c.tenantId, fecha, ini, fin, excepto)) {
    const cerca = (libres?.horas ?? []).slice().sort((a, b) => Math.abs(min(a) - min(hora)) - Math.abs(min(b) - min(hora))).slice(0, 4).sort();
    return { error: `${nombreEquipo(c, barberId)} ya tiene una cita a esa hora. ${cerca.length ? `Horas libres más cercanas ese día: ${cerca.join(", ")}. Ofrécelas.` : "Ese día no le quedan horas libres."}` };
  }
  if (fecha === c.hoy && min(hora) < c.ahoraMin) return { aviso: "Esa hora de hoy ya pasó." };
  if (!libres || libres.motivo === "fuera_de_plazo" || libres.horas.includes(hora)) return {};
  return { aviso: libres.motivo === "vacaciones" ? "Ese día está de vacaciones." : libres.motivo === "bloqueado" ? "Ese día tiene la agenda cerrada." : libres.motivo === "cerrado" ? "Ese día normalmente no atiende." : "Esa hora no aparece como libre: puede estar fuera de su horario, en su colación o en una hora bloqueada." };
}

export async function proponer(c: Ctx, nombre: string, e: any): Promise<ResultadoPropuesta> {
  const lista = (l: Miembro[]) => l.map((m) => m.nombre).join(", ");
  const profs = (nombres: string[]): { ok: true; l: Miembro[] } | { ok: false; error: string } => {
    if (nombres.some((n) => /^tod[oa]s?$/i.test(n.trim()))) return c.rol === "barber" ? { ok: false, error: "Con esta cuenta solo se puede cambiar la agenda propia." } : { ok: true, l: c.equipo.filter((m) => m.atiende) };
    const l: Miembro[] = [];
    for (const n of nombres) { const p = profesionalEditable(c, n); if (!p.ok) return p; if (!l.some((x) => x.id === p.valor.id)) l.push(p.valor); }
    return { ok: true, l };
  };

  if (nombre === "agendar_cita") {
    const p = profesionalEditable(c, e.profesional); if (!p.ok) return p;
    if (e.fecha < c.hoy) return mal("Esa fecha ya pasó. Confirma el día.");
    const svs: Servicio[] = []; for (const n of e.servicios as string[]) { const s = servicio(c, n); if (!s.ok) return s; if (!svs.some((x) => x.id === s.valor.id)) svs.push(s.valor); }
    let cliente: { id?: string; nuevo?: { name: string; phone: string; email: string }; nombre: string; correo: string };
    if (e.cliente) {
      const id = c.refs.leer("K", e.cliente); if (!id) return mal("Busca primero la ficha con buscar_cliente.");
      const { data } = await c.sb.from("clients").select("id, name, email").eq("id", id).eq("tenant_id", c.tenantId).maybeSingle();
      if (!data) return mal("No se encontró la ficha del cliente.");
      cliente = { id: data.id, nombre: nombreSeguro(data.name), correo: data.email || "" };
    } else if (e.cliente_nuevo) {
      const n = { name: nombreSeguro(e.cliente_nuevo.nombre), phone: c.boveda.destapar(e.cliente_nuevo.telefono || "").trim(), email: c.boveda.destapar(e.cliente_nuevo.correo || "").trim() };
      if (n.name.length < 2 || n.phone.replace(/\D/g, "").length < 8 || !correoOk(n.email)) return mal("Para crear la ficha hacen falta nombre, celular y correo válidos. Pregunta los que falten; no los inventes.");
      cliente = { nuevo: n, nombre: n.name, correo: n.email };
    } else return mal("Falta el cliente: busca su ficha con buscar_cliente o pregunta para quién es.");
    const dur = svs.reduce((t, s) => t + s.duracion, 0);
    const h = await revisarHora(c, p.valor.id, e.fecha, e.hora, dur); if (h.error) return mal(h.error);
    return { ok: true, propuesta: {
      herramienta: nombre, datos: { barberId: p.valor.id, date: e.fecha, hora: e.hora, serviceIds: svs.map((s) => s.id), clientId: cliente.id ?? null, clienteNuevo: cliente.nuevo ?? null },
      titulo: `Agendar a ${cliente.nombre}`, detalle: [`${etiquetaFecha(e.fecha)} a las ${e.hora} con ${p.valor.nombre}`, `${svs.map((s) => s.nombre).join(" + ")} (${dur} min)`, ...(cliente.nuevo ? [`Ficha nueva: ${cliente.nuevo.phone}, ${cliente.nuevo.email}`] : [])],
      avisos: [...(h.aviso ? [h.aviso] : []), correoOk(cliente.correo) ? "Le llegará el correo de confirmación de siempre." : "No tiene correo: no le llegará confirmación."], riesgo: "normal", boton: "Sí, agendar",
    } };
  }

  if (nombre === "mover_cita") {
    const r = await leerCita(c, e.cita); if (!r.ok) return r; const a = r.a;
    if (!ACTIVAS.includes(a.status)) return mal(`Esa cita está ${ESTADO[a.status] || a.status}: no se puede mover.`);
    let barberId = a.barber_id as string;
    if (e.profesional) { const p = profesionalEditable(c, e.profesional); if (!p.ok) return p; barberId = p.valor.id; }
    const fecha = e.fecha || a.date, hora = e.hora || horaDe(a.start_time);
    if (fecha < c.hoy) return mal("Ese día ya pasó. Confirma la fecha.");
    if (fecha === a.date && hora === horaDe(a.start_time) && barberId === a.barber_id) return mal("La cita ya está en ese día, hora y profesional. Pregunta a qué hora la quieren.");
    const dur = Math.round((Date.parse(a.end_time) - Date.parse(a.start_time)) / 60000);
    const h = await revisarHora(c, barberId, fecha, hora, dur, a.id); if (h.error) return mal(h.error);
    return { ok: true, propuesta: {
      herramienta: nombre, datos: { citaId: a.id, barberId, date: fecha, hora, duracion: dur, esperado: { start_time: a.start_time, status: a.status, barber_id: a.barber_id } },
      titulo: `Mover la cita de ${nombreSeguro(uno(a.client)?.name) || "cliente sin nombre"}`, detalle: [`Antes: ${etiquetaFecha(a.date)} a las ${horaDe(a.start_time)} con ${nombreEquipo(c, a.barber_id)}`, `Ahora: ${etiquetaFecha(fecha)} a las ${hora} con ${nombreEquipo(c, barberId)}`],
      avisos: [...(h.aviso ? [h.aviso] : []), correoOk(uno(a.client)?.email) ? "Le llegará un correo con el cambio." : "No tiene correo: avísale tú del cambio."], riesgo: "normal", boton: "Sí, mover",
    } };
  }

  if (nombre === "cancelar_cita" || nombre === "marcar_no_llego") {
    const r = await leerCita(c, e.cita); if (!r.ok) return r; const a = r.a;
    if (!ACTIVAS.includes(a.status)) return mal(`Esa cita ya está ${ESTADO[a.status] || a.status}.`);
    const esperado = { start_time: a.start_time, status: a.status, barber_id: a.barber_id };
    const abono = a.deposit_status === "paid" ? ["Tiene un abono pagado: esto NO lo devuelve. Se resuelve aparte en Abonos."] : [];
    if (nombre === "marcar_no_llego") {
      if (a.date > c.hoy || (a.date === c.hoy && min(horaDe(a.start_time)) > c.ahoraMin)) return mal("Todavía no es la hora de esa cita: no se puede marcar «No llegó». Si avisó que no viene, es cancelar_cita.");
      return { ok: true, propuesta: { herramienta: nombre, datos: { citaId: a.id, esperado }, titulo: "Marcar que no llegó", detalle: [queCita(c, a)], avisos: abono, riesgo: "normal", boton: "Sí, no llegó" } };
    }
    const nota = limpiarNota(e.nota), err = errorMotivoEquipo(e.motivo, nota); if (err) return mal(err);
    return { ok: true, propuesta: {
      herramienta: nombre, datos: { citaId: a.id, motivo: e.motivo, nota, esperado }, titulo: "Cancelar la cita", detalle: [queCita(c, a), serviciosDe(a), `Motivo: ${nota || etiquetaMotivo(e.motivo)}`].filter(Boolean),
      avisos: ["A la persona no le llega aviso: escríbele tú.", ...abono], riesgo: "alto", boton: "Sí, cancelar la cita",
    } };
  }

  if (nombre === "bloquear_agenda") {
    const r = profs(e.profesionales); if (!r.ok) return r; if (!r.l.length) return mal("No hay profesionales que atiendan.");
    if (e.desde < c.hoy) return mal("Ese día ya pasó. Confirma la fecha.");
    const dias = Math.round((Date.parse(e.hasta) - Date.parse(e.desde)) / 86400000) + 1;
    if (dias < 1 || dias > MAX_DIAS_BLOQUEO) return mal(`El período debe ir de menor a mayor y tener máximo ${MAX_DIAS_BLOQUEO} días.`);
    if (!!e.hora_inicio !== !!e.hora_fin) return mal("Falta la hora de inicio o de término. Pregúntala.");
    if (e.hora_inicio && e.hora_fin <= e.hora_inicio) return mal("La hora de término debe ser después de la de inicio.");
    const { data } = await c.sb.from("appointments").select("id, start_time, end_time").eq("tenant_id", c.tenantId).in("barber_id", r.l.map((m) => m.id)).gte("date", e.desde).lte("date", e.hasta).in("status", ACTIVAS).limit(500);
    const chocan = ((data as any[]) || []).filter((a) => !e.hora_inicio || (horaDe(a.start_time) < e.hora_fin && horaDe(a.end_time) > e.hora_inicio)).length;
    const cuando = dias === 1 ? etiquetaFecha(e.desde) : `del ${etiquetaFecha(e.desde)} al ${etiquetaFecha(e.hasta)} (${dias} días)`;
    return { ok: true, propuesta: {
      herramienta: nombre, datos: { barberIds: r.l.map((m) => m.id), desde: e.desde, hasta: e.hasta, horaInicio: e.hora_inicio || null, horaFin: e.hora_fin || null, motivo: nombreSeguro(e.motivo) || "Cerrado desde Oti" },
      titulo: `Cerrar la agenda de ${r.l.length > 3 ? `${r.l.length} profesionales` : lista(r.l)}`, detalle: [cuando, e.hora_inicio ? `De ${e.hora_inicio} a ${e.hora_fin}` : "Todo el día", ...(r.l.length > 3 ? [lista(r.l)] : [])],
      avisos: chocan ? [`Ya hay ${chocan} ${chocan === 1 ? "cita agendada" : "citas agendadas"} ahí: no se ${chocan === 1 ? "cancela" : "cancelan"}.`] : [], riesgo: r.l.length > 1 || dias > 7 ? "alto" : "normal", boton: "Sí, cerrar",
    } };
  }

  if (nombre === "quitar_bloqueo") {
    const ids: string[] = []; for (const x of e.bloqueos as string[]) { const id = c.refs.leer("B", x); if (!id) return mal("Mira primero los bloqueos con ver_bloqueos."); if (!ids.includes(id)) ids.push(id); }
    const { data } = await c.sb.from("barber_blocks").select("*").in("id", ids);
    const filas = ((data as any[]) || []).filter((b) => !b.hold_ref && c.equipo.some((m) => m.id === b.barber_id) && (c.rol !== "barber" || b.barber_id === c.userId));
    if (!filas.length || filas.length !== ids.length) return mal("Alguno de esos bloqueos ya no existe o no se puede quitar. Vuelve a mirarlos.");
    return { ok: true, propuesta: {
      herramienta: nombre, datos: { ids }, titulo: filas.length === 1 ? "Quitar el bloqueo" : `Quitar ${filas.length} bloqueos`,
      detalle: [...filas.slice(0, 6).map((b) => `${nombreEquipo(c, b.barber_id)} · ${etiquetaFecha(b.date)} · ${b.all_day ? "todo el día" : `${String(b.start_time).slice(0, 5)} a ${String(b.end_time).slice(0, 5)}`}`), ...(filas.length > 6 ? [`y ${filas.length - 6} más`] : [])],
      avisos: ["Esas horas quedan abiertas para reservar."], riesgo: "alto", boton: "Sí, quitar",
    } };
  }

  if (nombre === "abrir_dia_extra") {
    const r = profs(e.profesionales); if (!r.ok) return r;
    if (e.fecha < c.hoy) return mal("Esa fecha ya pasó.");
    if (e.hora_fin <= e.hora_inicio) return mal("La hora de término debe ser después de la de inicio.");
    return { ok: true, propuesta: { herramienta: nombre, datos: { barberIds: r.l.map((m) => m.id), date: e.fecha, desde: e.hora_inicio, hasta: e.hora_fin }, titulo: `Abrir el ${etiquetaFecha(e.fecha)}`, detalle: [`${lista(r.l)}, de ${e.hora_inicio} a ${e.hora_fin}`, "Solo ese día; el horario semanal no cambia."], avisos: [], riesgo: r.l.length > 3 ? "alto" : "normal", boton: "Sí, abrir" } };
  }

  if (nombre === "crear_nota") {
    if (c.rol !== "admin" && c.rol !== "super_admin") return mal("Las notas son solo del administrador.");
    const v = validarNota({ texto: c.boveda.destapar(e.texto), dia: e.dia ?? null }); if (!v.ok) return mal(v.error);
    return { ok: true, propuesta: { herramienta: nombre, datos: v.value, titulo: "Dejar una nota en tu Dashboard", detalle: [v.value.texto, ...(v.value.dia ? [`Día ${v.value.dia} de cada mes`] : [])], avisos: [], riesgo: "normal", boton: "Sí, dejar nota" } };
  }
  return mal("Herramienta desconocida.");
}
