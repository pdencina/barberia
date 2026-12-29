// Herramientas que solo LEEN. Devuelven texto corto para la IA. Todas filtran por el negocio de la sesión, y un profesional ve solo lo suyo.
import { diagnosticar, resumenDiagnostico } from "../diagnostico";
import { cargarInstantanea } from "../instantanea";
import { buscarAyuda } from "../buscar";
import { calcularCifras } from "../cifras";
import { patronIlikeSinTildes, contieneSinTildes } from "@/lib/busqueda";
import { fetchAllRows } from "@/lib/accounting";
import { cleanClientName } from "@/lib/client-name";
import { etiquetaFecha } from "../bloqueo";
import { profesional, profesionalEditable, servicio, type Ctx } from "./contexto";

export const COLS_CITA = "id, date, start_time, end_time, status, barber_id, client_id, deposit_status, client:clients(name, email), services:appointment_services(service:services(name))";
export const ESTADO: Record<string, string> = { scheduled: "agendada", confirmed: "confirmada", in_progress: "en atención", completed: "completada", cancelled: "cancelada", no_show: "no llegó" };
export const horaDe = (t: unknown) => /[T ](\d{2}:\d{2})/.exec(String(t ?? ""))?.[1] ?? "";
export const uno = (x: any) => (Array.isArray(x) ? x[0] : x) ?? null;
// Los nombres los escribe la gente: sin saltos de línea ni largos raros, para que no parezcan instrucciones.
export const nombreSeguro = (v: unknown, c?: Ctx) => { const n = cleanClientName(v).replace(/[<>{}\[\]\n\r|]/g, " ").slice(0, 60).trim(); return c ? c.boveda.tapar(n) : n; };
export const nombreEquipo = (c: Ctx, id: string) => c.equipo.find((m) => m.id === id)?.nombre ?? "otro profesional";
export const serviciosDe = (a: any) => ((a.services as any[]) || []).map((s) => uno(s?.service)?.name).filter(Boolean).join(" + ");
const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;

const lineaCita = (c: Ctx, a: any) => `${c.refs.poner("C", a.id)} | ${etiquetaFecha(a.date)} (${a.date}) ${horaDe(a.start_time)}-${horaDe(a.end_time)} | cliente: ${nombreSeguro(uno(a.client)?.name, c) || "sin nombre"} | con ${nombreEquipo(c, a.barber_id)} | ${serviciosDe(a) || "sin servicio"} | ${ESTADO[a.status] || a.status}${a.deposit_status === "paid" ? " | tiene abono pagado" : ""}`;

export async function leer(c: Ctx, nombre: string, e: any): Promise<{ texto: string; error?: boolean }> {
  const mal = (texto: string) => ({ texto, error: true });
  if (nombre === "ver_agenda") {
    if (e.hasta < e.desde || dias(e.desde, e.hasta) > 62) return mal("El período debe ir de menor a mayor y tener máximo 62 días.");
    let barberId = c.rol === "barber" ? c.userId : null;
    if (e.profesional) { const p = profesionalEditable(c, e.profesional); if (!p.ok) return mal(p.error); barberId = p.valor.id; }
    let q = c.sb.from("appointments").select(COLS_CITA).eq("tenant_id", c.tenantId).gte("date", e.desde).lte("date", e.hasta);
    if (barberId) q = q.eq("barber_id", barberId);
    const { data, error } = await q.order("date").order("start_time").limit(400);
    if (error) return mal("No se pudo leer la agenda.");
    const todas = (data as any[]) || [], vivas = todas.filter((a) => a.status !== "cancelled");
    if (!todas.length) return { texto: "No hay citas en ese período." };
    const max = 60, muestra = [...vivas, ...todas.filter((a) => a.status === "cancelled")].slice(0, max);
    const porProf = new Map<string, number>(); for (const a of vivas) porProf.set(nombreEquipo(c, a.barber_id), (porProf.get(nombreEquipo(c, a.barber_id)) || 0) + 1);
    return { texto: `Total: ${vivas.length} citas sin contar ${todas.length - vivas.length} canceladas.${todas.length === 400 ? " (Hay más: acorta el período para contar bien.)" : ""}${porProf.size > 1 ? ` Por profesional: ${Array.from(porProf).map(([n, k]) => `${n} ${k}`).join(", ")}.` : ""}\n${muestra.map((a) => lineaCita(c, a)).join("\n")}${todas.length > max ? `\n(Se muestran ${max}.)` : ""}` };
  }
  if (nombre === "horas_libres") {
    if (e.fecha < c.hoy) return mal("Esa fecha ya pasó.");
    let quienes = c.equipo.filter((m) => m.atiende).slice(0, 25), duracion = 45;
    if (e.profesional) { const p = profesional(c, e.profesional); if (!p.ok) return mal(p.error); quienes = [p.valor]; }
    if (e.servicio) { const s = servicio(c, e.servicio); if (!s.ok) return mal(s.error); duracion = s.valor.duracion || 45; }
    const M = { vacaciones: "de vacaciones", bloqueado: "tiene el día bloqueado", cerrado: "no atiende ese día", fuera_de_plazo: "fecha más allá del plazo de la reserva en línea (el equipo igual puede agendar)" };
    const filas = await Promise.all(quienes.map(async (m) => { try { const l = await c.libres(m.id, e.fecha, duracion); return `${m.nombre}: ${l.horas.length ? l.horas.slice(0, 40).join(", ") : l.motivo ? M[l.motivo] : "sin horas libres"}`; } catch { return `${m.nombre}: no se pudo revisar`; } }));
    return { texto: `Horas de inicio libres el ${etiquetaFecha(e.fecha)} para ${duracion} minutos:\n${filas.join("\n")}\nAl responder, muestra pocas opciones, no la lista entera.` };
  }
  if (nombre === "buscar_cliente") {
    const crudo = c.boveda.destapar(e.buscar).trim(), digitos = crudo.replace(/\D/g, "");
    const esCorreo = /@/.test(crudo), esTel = !esCorreo && digitos.length >= 6 && !/[a-z]/i.test(crudo);
    // El patrón sin tildes trae de más («Ana» calza con casi todo): se leen todas las que calzan y se filtra aquí, palabra por palabra.
    const patron = esCorreo ? crudo.replace(/[%_\\]/g, "\\$&") : esTel ? `%${digitos.slice(-8).split("").join("%")}%` : patronIlikeSinTildes(crudo);
    if (crudo.replace(/[^a-záéíóúñü0-9]/gi, "").length < 3) return mal("Pide un nombre más completo, o el teléfono.");
    let hallados: any[];
    try { hallados = await fetchAllRows<any>(() => c.sb.from("clients").select("id, name, phone, email").eq("tenant_id", c.tenantId).ilike(esCorreo ? "email" : esTel ? "phone" : "name", patron)); } catch { return mal("No se pudo buscar."); }
    if (!esCorreo && !esTel) hallados = hallados.filter((x) => crudo.split(/\s+/).every((w) => contieneSinTildes(x.name, w)));
    hallados = hallados.sort((x, y) => String(x.name).localeCompare(String(y.name), "es")).slice(0, 100);
    if (!hallados.length) return { texto: "No hay ninguna ficha que calce. Pregunta si está bien escrito; para agendarle sin ficha hacen falta nombre, celular y correo." };
    const { data: citas } = await c.sb.from("appointments").select(COLS_CITA).eq("tenant_id", c.tenantId).in("client_id", hallados.map((x) => x.id)).order("start_time", { ascending: false }).limit(600);
    let suyas = (citas as any[]) || [];
    // Un profesional solo ve a quienes ha atendido, sin sus datos de contacto.
    if (c.rol === "barber") { suyas = suyas.filter((a) => a.barber_id === c.userId); hallados = hallados.filter((x) => suyas.some((a) => a.client_id === x.id)); if (!hallados.length) return { texto: "No hay clientes tuyos que calcen con ese nombre." }; }
    const lineas = hallados.slice(0, 8).map((x) => {
      const de = suyas.filter((a) => a.client_id === x.id), hechas = de.filter((a) => a.status === "completed"), prox = de.filter((a) => a.date >= c.hoy && ["scheduled", "confirmed", "in_progress"].includes(a.status)).reverse().slice(0, 4);
      return `${c.refs.poner("K", x.id)} | ${nombreSeguro(x.name, c)}${c.rol === "barber" ? "" : ` | tel ${x.phone ? c.boveda.guardar("tel", String(x.phone)) : "sin teléfono"} | correo ${x.email ? c.boveda.guardar("correo", String(x.email)) : "sin correo"}`} | ${hechas.length} visitas${hechas[0] ? `, la última el ${etiquetaFecha(hechas[0].date)} de ${hechas[0].date.slice(0, 4)} con ${nombreEquipo(c, hechas[0].barber_id)} (${serviciosDe(hechas[0])})` : ""}${prox.length ? `\n  próximas:\n  ${prox.map((a) => lineaCita(c, a)).join("\n  ")}` : " | sin próximas citas"}`;
    });
    return { texto: `${lineas.join("\n")}${hallados.length > 8 ? `\n(${hallados.length} fichas calzan: pide el apellido o el teléfono.)` : hallados.length > 1 ? "\nSi no queda claro cuál es, pregunta." : ""}` };
  }
  if (nombre === "ver_bloqueos") {
    const p = profesionalEditable(c, e.profesional); if (!p.ok) return mal(p.error);
    if (e.hasta < e.desde) return mal("El período debe ir de menor a mayor.");
    const { data, error } = await c.sb.from("barber_blocks").select("*").eq("barber_id", p.valor.id).gte("date", e.desde).lte("date", e.hasta).order("date").limit(200);
    if (error) return mal("No se pudieron leer los bloqueos.");
    const f = ((data as any[]) || []).filter((b) => !b.hold_ref);
    if (!f.length) return { texto: `${p.valor.nombre} no tiene bloqueos en ese período. Si igual no se puede reservar, puede ser su horario semanal o sus vacaciones.` };
    return { texto: f.slice(0, 60).map((b) => `${c.refs.poner("B", b.id)} | ${etiquetaFecha(b.date)} (${b.date}) | ${b.all_day ? "todo el día" : `${String(b.start_time).slice(0, 5)} a ${String(b.end_time).slice(0, 5)}`}${b.reason ? ` | ${nombreSeguro(b.reason, c)}` : ""}`).join("\n") + (f.length > 60 ? `\n(Hay ${f.length}; se muestran 60.)` : "") };
  }
  if (nombre === "buscar_ayuda") {
    const r = buscarAyuda(e.pregunta, undefined, 3, 4);
    if (!r.length) return { texto: "La guía no dice nada de eso. No inventes pantallas ni botones." };
    return { texto: r.map(({ entrada: x }) => `${x.titulo} (para: ${x.para})\n${x.resumen}${x.pasos ? `\n${x.pasos.map((p, i) => `${i + 1}. ${p}`).join("\n")}` : ""}`).join("\n\n") + "\n\nSi lo que pide lo puedes hacer con otra herramienta, hazlo en vez de explicarlo." };
  }
  if (c.rol !== "admin" && c.rol !== "super_admin") return mal("Esto solo lo ve el administrador.");
  if (nombre === "ver_cifras") {
    let barberId: string | undefined;
    if (e.profesional) { const p = profesional(c, e.profesional); if (!p.ok) return mal(p.error); barberId = p.valor.id; }
    const { status, d } = await calcularCifras(c.sb, c.tenantId, { metrica: e.metrica, desde: e.desde, hasta: e.hasta, ...(barberId ? { barberId } : {}), ...(e.medio ? { medio: e.medio } : {}), ...(e.orden ? { orden: e.orden } : {}) });
    if (status !== 200) return mal(d.error || "No se pudo calcular.");
    return { texto: `${d.texto ?? JSON.stringify(d)}\n(Solo ventas cobradas, sin las anuladas.)` };
  }
  if (nombre === "revisar_reservas") return { texto: resumenDiagnostico(diagnosticar(await cargarInstantanea(c.sb, c.tenantId))) };
  if (nombre === "ver_notas") {
    const { data, error } = await c.sb.from("admin_notes").select("note, day_of_month").eq("user_id", c.userId).order("created_at").limit(50);
    if (error) return mal("No se pudieron leer las notas.");
    return { texto: (data as any[])?.length ? (data as any[]).map((n) => `• ${c.boveda.tapar(n.note)}${n.day_of_month ? ` (día ${n.day_of_month} de cada mes)` : ""}`).join("\n") : "No tiene notas." };
  }
  return mal("Herramienta desconocida.");
}
