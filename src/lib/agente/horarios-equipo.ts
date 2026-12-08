// Horario semanal de cada profesional (Profesionales > Horario) como texto para la IA del agente y para los análisis.
// Así la IA sabe, por ejemplo, que "las 6" con alguien que atiende de 06:00 a 10:00 es en la mañana.
import { resumenSemana, type TramoDia } from "./horario-profesional";

export function textoHorariosEquipo(pros: { id: string; nombre: string }[], semana: Record<string, TramoDia[]>): string {
  const lineas = pros
    .map((p) => { const tr = semana[p.id] ?? []; return tr.some((t) => t.trabaja) ? `• ${p.nombre}: ${resumenSemana(tr).replace(/\n• /g, " · ")}` : null; })
    .filter((l): l is string => l !== null);
  if (lineas.length === 0) return "";
  return `HORARIOS DEL EQUIPO (datos reales de la agenda; las horas son de 24 h). Una hora fuera de este horario no se puede reservar con ese profesional: si un cliente dice "las 6" con alguien que solo atiende en la mañana, son las 06:00 AM, no las 6 de la tarde; no lo trates como error del sistema.\n${lineas.join("\n")}`;
}

/** Agrega los horarios del equipo al contexto del negocio. Si algo falla, devuelve el contexto tal cual. */
export async function contextoConHorarios(db: any, tenantId: string, contexto: string): Promise<string> {
  try {
    const p = await db.from("profiles").select("id,name").eq("tenant_id", tenantId).eq("active", true);
    if (p.error || !p.data?.length) return contexto;
    const pros = (p.data as any[]).filter((x) => x.id && x.name).map((x) => ({ id: String(x.id), nombre: String(x.name) }));
    const r = await db.from("barber_schedule").select("barber_id,day_of_week,is_working,start_time,end_time").in("barber_id", pros.map((x) => x.id));
    if (r.error) return contexto;
    const semana: Record<string, TramoDia[]> = {};
    for (const x of (r.data ?? []) as any[]) (semana[x.barber_id] ??= []).push({ dia: Number(x.day_of_week), trabaja: x.is_working === true, desde: String(x.start_time ?? "00:00").slice(0, 5), hasta: String(x.end_time ?? "00:00").slice(0, 5) });
    const extra = textoHorariosEquipo(pros, semana);
    return extra ? `${contexto}\n\n${extra}` : contexto;
  } catch { return contexto; }
}
