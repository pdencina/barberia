// Política de inasistencias (migración 231). Apagada por defecto; sin la migración todo funciona como antes.
import { aHoraPared } from "@/lib/cancel-reasons";

export const LIMITE_INASISTENCIAS = 2; // a la segunda se bloquean las reservas en línea
export const PLANTILLA_AVISO = "inasistencia_aviso";
export const PLANTILLA_BLOQUEO = "inasistencia_bloqueo";
export const MENSAJE_BLOQUEO = "No es posible reservar en línea con estos datos por inasistencias anteriores. Escríbenos por WhatsApp para revisar tu caso.";

/** Variables: [nombre, negocio, fecha, hora]. Debe calzar con la plantilla aprobada en Meta. */
export function textoInasistencia(bloqueado: boolean, v: readonly string[]): string {
  const base = `Hola ${v[0]}, te escribimos desde ${v[1]}. Tenías hora el ${v[2]} a las ${v[3]} y no asististe. Cuando se agenda y no se viene, el profesional pierde ese espacio, que pudo usar otra persona que sí podía venir, y también pierde ese dinero.`;
  return bloqueado
    ? `${base} Como ya te había pasado antes, tus próximas reservas en línea quedaron bloqueadas. Si quieres volver a agendar, escríbenos y lo revisamos. Gracias por entender.`
    : `${base} Si no puedes llegar, cancela o avísanos con anticipación. Si vuelve a pasar, el sistema bloqueará tus próximas reservas en línea. ¡Gracias por entender!`;
}

/** Desde cuándo cuenta la política en este negocio; null = apagada (o sin la migración). */
export async function politicaDesde(db: any, tenantId: string): Promise<string | null> {
  const r = await db.from("tenants").select("no_show_policy_since").eq("id", tenantId).maybeSingle();
  return r.error ? null : r.data?.no_show_policy_since ?? null;
}

/** Fichas que comparten celular o correo: así no se salta el bloqueo creando otra ficha. */
export async function fichasDelContacto(db: any, tenantId: string, c: { phone?: string | null; email?: string | null }): Promise<string[]> {
  const nueve = String(c.phone ?? "").replace(/\D/g, "").slice(-9), correo = String(c.email ?? "").trim().toLowerCase();
  const ids = new Set<string>();
  const sumar = (r: any) => { for (const x of r.data ?? []) ids.add(x.id); };
  if (nueve.length === 9) sumar(await db.from("clients").select("id").eq("tenant_id", tenantId).eq("phone9", nueve).limit(20));
  if (/^\S+@\S+\.\S+$/.test(correo)) sumar(await db.from("clients").select("id").eq("tenant_id", tenantId).ilike("email", correo.replace(/[\\%_]/g, "\\$&")).limit(20));
  // Las fichas halladas por correo arrastran a las que comparten su celular.
  if (ids.size) {
    const f = await db.from("clients").select("phone9").eq("tenant_id", tenantId).in("id", Array.from(ids));
    const nueves = Array.from(new Set((f.data ?? []).map((x: any) => x.phone9).filter(Boolean)));
    if (nueves.length) sumar(await db.from("clients").select("id").eq("tenant_id", tenantId).in("phone9", nueves).limit(40));
  }
  return Array.from(ids);
}

/** Inasistencias que cuentan: desde que se activó la política o desde que el equipo volvió a permitirle reservar. */
export async function contarInasistencias(db: any, tenantId: string, ids: string[], desde: string): Promise<number> {
  if (!ids.length) return 0;
  const u = await db.from("clients").select("no_show_unblocked_at").eq("tenant_id", tenantId).in("id", ids);
  const corte = Math.max(Date.parse(desde), ...(u.data ?? []).map((x: any) => Date.parse(x.no_show_unblocked_at) || 0));
  const r = await db.from("appointments").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("status", "no_show").in("client_id", ids).gte("start_time", new Date(corte).toISOString());
  return r.error ? 0 : r.count ?? 0;
}

/** Ante cualquier error se deja reservar. */
export async function reservaBloqueada(db: any, tenantId: string, c: { phone?: string | null; email?: string | null }): Promise<boolean> {
  try {
    const desde = await politicaDesde(db, tenantId);
    if (!desde) return false;
    return (await contarInasistencias(db, tenantId, await fichasDelContacto(db, tenantId, c), desde)) >= LIMITE_INASISTENCIAS;
  } catch { return false; }
}

/** Hoy a las 00:00 de Chile escrita como UTC: desde ahí cuenta al encender. */
export const inicioDeHoy = () => `${aHoraPared(new Date()).toISOString().slice(0, 10)}T00:00:00.000Z`;
