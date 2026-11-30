// Promoción con código (influencers): 20 % menos los 3 primeros meses y el 4.º gratis; desde el 5.º, precio normal.
// El primer mes siempre se paga. Solo suscripciones mensuales (Basic, Starter y Pro). El mes gratis se entrega reembolsando ese cobro.
export const PROMO = {
  codigos: ["lookyestudio", "Nicolas-Levels", "Fernanda-masoterapia", "oscar-aburto"],
  descuentoPct: 20,
  mesesConDescuento: 3,
  hasta: "2026-12-05T23:59:59-03:00",
} as const;
/** El cobro que se devuelve completo (mes gratis). */
export const MES_GRATIS = PROMO.mesesConDescuento + 1;

const limpiar = (c: unknown) => String(c ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** El código tal como se publica (acepta mayúsculas, espacios o sin guion), o null. */
export const codigoDePromo = (c: unknown): string | null => PROMO.codigos.find((x) => limpiar(x) === limpiar(c)) || null;
export const promoVigente = (ahora = new Date()) => ahora.getTime() <= new Date(PROMO.hasta).getTime();
export const promoAplicaA = (plan: string, periodo: string) => periodo === "monthly" && ["basic", "starter", "pro"].includes(plan);
export const montoPromo = (completo: number) => Math.round((completo * (100 - PROMO.descuentoPct)) / 100);

export type EvaluacionPromo = { ok: true; codigo: string } | { ok: false; motivo: string };
export function evaluarPromo(codigo: unknown, plan: string, periodo: string, ahora = new Date()): EvaluacionPromo {
  const c = codigoDePromo(codigo);
  if (!c) return { ok: false, motivo: "Ese código no existe" };
  if (!promoVigente(ahora)) return { ok: false, motivo: "La promoción terminó el 5 de diciembre" };
  if (!promoAplicaA(plan, periodo)) return { ok: false, motivo: "El código vale para Basic, Starter y Pro con pago mensual" };
  return { ok: true, codigo: c };
}

export interface CanjePromo { id: string; fullAmount: number; discountAmount: number; freePaymentId: string | null; refunded: boolean }
export interface RepoPromo {
  marcarCobroGratis(id: string, paymentId: string): Promise<void>;
  marcarReembolsado(id: string): Promise<void>;
  cerrar(id: string): Promise<void>;
}
export interface MpPromo {
  reembolsar(paymentId: string, monto: number, clave: string): Promise<boolean>;
  cambiarMonto(preapprovalId: string, monto: number): Promise<boolean>;
}

/**
 * Se llama con cada cobro aprobado (y desde el cron para reintentar). `cobros` = cobros aprobados desde que se usó el código.
 * En el 4.º devuelve el cobro y vuelve al precio normal (el actual de la suscripción, por si cambió de plan). Repetirlo no duplica nada.
 */
export async function aplicarPromo(
  o: { canje: CanjePromo; cobros: number; cobro: { paymentId: string | null; monto: number } | null; preapprovalId: string; precioNormal: number },
  repo: RepoPromo, mp: MpPromo
): Promise<{ reembolsado: boolean; cerrado: boolean; avisos: string[] }> {
  const out = { reembolsado: o.canje.refunded, cerrado: false, avisos: [] as string[] };
  if (o.cobros < MES_GRATIS) return out;
  let pago = o.canje.freePaymentId;
  if (!pago && o.cobros === MES_GRATIS && o.cobro?.paymentId) { pago = o.cobro.paymentId; await repo.marcarCobroGratis(o.canje.id, pago); }
  if (!out.reembolsado) {
    // Se devuelve como máximo lo que costaba el mes del plan contratado con el código.
    const monto = o.cobro && o.cobro.paymentId === pago ? Math.min(o.cobro.monto, o.canje.discountAmount) : o.canje.discountAmount;
    if (pago && (await mp.reembolsar(pago, monto, `promo-gratis-${o.canje.id}`))) { await repo.marcarReembolsado(o.canje.id); out.reembolsado = true; }
    else out.avisos.push("No se pudo devolver el cobro del mes gratis");
  }
  const normal = o.precioNormal > 0 ? o.precioNormal : o.canje.fullAmount;
  if (await mp.cambiarMonto(o.preapprovalId, normal)) {
    if (out.reembolsado) { await repo.cerrar(o.canje.id); out.cerrado = true; }
  } else out.avisos.push("No se pudo volver al precio normal");
  return out;
}
