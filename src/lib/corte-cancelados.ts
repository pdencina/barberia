// Quien canceló su suscripción mantiene el acceso hasta el fin de lo pagado. Antes del corte se le avisa por correo
// (3 días antes; si el período ya venció sin aviso, se le dan 3 días desde el aviso). `grace_until` = fecha de corte ya avisada.
export const DIAS_AVISO = 3;
const DIA = 86400000;

export type PasoCorte = { paso: "nada" } | { paso: "avisar"; corte: Date } | { paso: "suspender" };

export function pasoDeCorte(sub: { current_period_end: string | null; grace_until: string | null }, ahora = new Date()): PasoCorte {
  if (!sub.current_period_end) return { paso: "nada" };
  if (sub.grace_until) return new Date(sub.grace_until).getTime() < ahora.getTime() ? { paso: "suspender" } : { paso: "nada" };
  const fin = new Date(sub.current_period_end).getTime();
  if (fin - ahora.getTime() > DIAS_AVISO * DIA) return { paso: "nada" };
  return { paso: "avisar", corte: new Date(Math.max(fin, ahora.getTime() + DIAS_AVISO * DIA)) };
}
