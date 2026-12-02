// Reglas para que un socio agende: período pagado, fechas, días, horario, profesionales, cupos del mes,
// rango entre citas y «todas desde ya». Sin base de datos ni red: se prueba con scripts/test-membresias-reglas.ts.
import type { AjustesPlan, ServicioPlan } from "@/lib/membresias";

export interface CitaSocio { id: string; fecha: string; serviceId: string; estado: string; pasada: boolean }
export interface Contexto {
  ajustes: AjustesPlan;
  servicios: ServicioPlan[];          // del plan tal como lo compró
  kind: "mensual" | "prepago";
  periodoInicio: string;              // YYYY-MM-DD
  periodoFin: string;                 // YYYY-MM-DD (exclusivo)
  hoy: string;                        // YYYY-MM-DD (hora de Chile)
  citas: CitaSocio[];                 // sus citas de membresía (no canceladas)
}

const dia = (f: string) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)) / 86400_000;
export const diasEntre = (a: string, b: string) => Math.round(dia(b) - dia(a));
const diaSemana = (f: string) => { const d = new Date(dia(f) * 86400_000).getUTCDay(); return d === 0 ? 7 : d; }; // 1 = lunes

// Sesiones que le quedan de cada servicio en el período (el prepago suma todos sus meses).
export function cupos(ctx: Pick<Contexto, "servicios" | "kind" | "citas" | "periodoInicio" | "periodoFin">, meses = 1) {
  const incluidos = ctx.servicios.filter((s) => s.role === "principal" && (s.applies_to === "todas" || s.applies_to === ctx.kind));
  return incluidos.map((s) => {
    const total = s.quantity * (ctx.kind === "prepago" ? meses : 1);
    const usadas = ctx.citas.filter((c) => c.serviceId === s.service_id && c.fecha >= ctx.periodoInicio && c.fecha < ctx.periodoFin).length;
    return { serviceId: s.service_id, total, usadas, quedan: Math.max(0, total - usadas) };
  });
}

// ¿Puede usar esa FECHA (sin mirar la hora)? Devuelve el motivo si no.
export function validarFecha(ctx: Contexto, fecha: string, serviceId: string, barberId: string, ignorarCitaId?: string, meses = 1): string | null {
  const a = ctx.ajustes;
  if (fecha < ctx.hoy) return "Esa fecha ya pasó.";
  if (fecha < ctx.periodoInicio || fecha >= ctx.periodoFin) return "Esa fecha está fuera del período pagado de tu membresía.";
  if (a.rangos.length && !a.rangos.some((r) => fecha >= r.desde && fecha <= r.hasta)) return "Tu membresía no vale en esa fecha.";
  if (a.dias.length && !a.dias.includes(diaSemana(fecha))) return "Tu membresía no vale ese día de la semana.";
  if (a.profesionalIds.length && !a.profesionalIds.includes(barberId)) return "Tu membresía no incluye a ese profesional.";

  const otras = ctx.citas.filter((c) => c.id !== ignorarCitaId);
  if (!ignorarCitaId) {
    const c = cupos({ ...ctx, citas: otras }, meses).find((x) => x.serviceId === serviceId);
    if (!c) return "Ese servicio no está incluido en tu membresía.";
    if (c.quedan <= 0) return "Ya usaste todas las sesiones de ese servicio en este período.";
    if (!a.siguientes.todasDesdeYa && otras.some((x) => !x.pasada && x.fecha >= ctx.hoy)) return "Ya tienes una hora agendada. Podrás agendar la siguiente después de esa visita.";
    if (a.reserva.modo === "dias_mes") {
      const d = Number(ctx.hoy.slice(8, 10));
      if (d < a.reserva.diaDesde || d > a.reserva.diaHasta) return `Las horas de tu membresía se agendan del día ${a.reserva.diaDesde} al ${a.reserva.diaHasta} de cada mes.`;
    }
  }

  // Rango entre citas: separación mínima con todas, y la anterior más cercana a no más del máximo.
  const { separacionMin, separacionMax } = a.siguientes;
  for (const o of otras) {
    const gap = Math.abs(diasEntre(o.fecha, fecha));
    if (gap < separacionMin) return `Entre una cita y otra debe haber al menos ${separacionMin} días.`;
  }
  const anterior = otras.filter((o) => o.fecha < fecha).sort((x, y) => (x.fecha < y.fecha ? 1 : -1))[0];
  if (anterior && diasEntre(anterior.fecha, fecha) > separacionMax) return `Tu siguiente cita debe ser como máximo ${separacionMax} días después de la anterior (${anterior.fecha}).`;
  return null;
}

// ¿Sirve esa HORA? (horario de la membresía). hora = "HH:MM".
export function validarHora(a: AjustesPlan, hora: string): string | null {
  if (a.horaDesde && hora < a.horaDesde) return `Tu membresía vale desde las ${a.horaDesde}.`;
  if (a.horaHasta && hora >= a.horaHasta) return `Tu membresía vale hasta las ${a.horaHasta}.`;
  return null;
}

// ¿Puede mover esa cita? horasFaltan = horas que quedan para la cita.
export function puedeMover(a: AjustesPlan, horasFaltan: number): string | null {
  if (!a.mover.on) return "Tu membresía no permite cambiar la hora. Contacta al negocio.";
  if (horasFaltan < a.mover.horasAntes) return `Las horas se pueden mover hasta ${a.mover.horasAntes} horas antes.`;
  return null;
}

// Correo para agendar: ¿toca mandarlo hoy? (última visita hace N días, sin hora futura y con sesiones disponibles)
export function tocaCorreo(ctx: Contexto, yaAvisadoPor: string | null, meses = 1): string | null {
  const s = ctx.ajustes.siguientes;
  if (!s.correo) return null;
  if (ctx.citas.some((c) => !c.pasada && c.fecha >= ctx.hoy)) return null;
  const ultima = ctx.citas.filter((c) => c.pasada).map((c) => c.fecha).sort().pop();
  if (!ultima || ultima === yaAvisadoPor) return null;
  if (diasEntre(ultima, ctx.hoy) < s.correoDias) return null;
  if (!cupos(ctx, meses).some((c) => c.quedan > 0)) return null;
  return ultima;
}
