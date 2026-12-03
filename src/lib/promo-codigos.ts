// Promoción con código (influencers): meses 1 y 2 con 20 % menos, el mes 3 NO se cobra, el mes 4 con 20 % menos y desde el 5.º precio
// normal. El primer mes siempre se paga. Solo suscripciones mensuales (Basic, Starter y Pro).
// El mes gratis: tras el 2.º cobro se pausa la suscripción en Mercado Pago y se reanuda cuando ya pasó la fecha del mes 3.
export const PROMO = {
  codigos: ["lookyestudio", "Nicolas-Levels", "Fernanda-masoterapia", "oscar-aburto"],
  descuentoPct: 20,
  mesesConDescuento: 3,
  mesGratis: 3,
  hasta: "2026-12-05T23:59:59-03:00",
} as const;
// Código PREPAGO (diciembre): se paga todo de una vez, 2 meses con 40 % menos, y el 3.er mes va gratis (90 días de plan).
// Basic, Starter y Pro (no Lite). Pago único por Checkout Pro: no queda suscripción que pausar.
export const PREPAGO = {
  codigos: ["nico-levels-diciembre"],
  descuentoPct: 40,
  mesesPagados: 2,
  diasCubiertos: 90,
  hasta: "2026-12-31T23:59:59-03:00",
} as const;
export const PERIODO_PREPAGO = "prepaid";

// Código de PRUEBA GRATIS: suscripción mensual normal (Basic, Starter y Pro) cuyo primer cobro sale a los 14 días
// (free_trial de Mercado Pago). Se inscribe la tarjeta al empezar; si cancela antes del día 14, no se cobra nada.
export const PRUEBA = { codigos: ["nicolevels-14dias"], dias: 14, hasta: "2026-12-31T23:59:59-03:00" } as const;
const limpiar = (c: unknown) => String(c ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** El código tal como se publica (acepta mayúsculas, espacios o sin guion), o null. */
export const codigoDePromo = (c: unknown): string | null => PROMO.codigos.find((x) => limpiar(x) === limpiar(c)) || null;
export const promoVigente = (ahora = new Date()) => ahora.getTime() <= new Date(PROMO.hasta).getTime();
export const promoAplicaA = (plan: string, periodo: string) => periodo === "monthly" && ["basic", "starter", "pro"].includes(plan);
export const montoPromo = (completo: number) => Math.round((completo * (100 - PROMO.descuentoPct)) / 100);

export const codigoDePrepago = (c: unknown): string | null => PREPAGO.codigos.find((x) => limpiar(x) === limpiar(c)) || null;
export const prepagoVigente = (ahora = new Date()) => ahora.getTime() <= new Date(PREPAGO.hasta).getTime();
/** Total del pago único: 2 meses con 40 % menos (el 3.º es gratis). */
export const montoPrepago = (mensual: number) => Math.round((mensual * PREPAGO.mesesPagados * (100 - PREPAGO.descuentoPct)) / 100);
export function evaluarPrepago(codigo: unknown, plan: string, ahora = new Date()): EvaluacionPromo {
  const c = codigoDePrepago(codigo);
  if (!c) return { ok: false, motivo: "Ese código no existe" };
  if (!prepagoVigente(ahora)) return { ok: false, motivo: "La promoción terminó el 31 de diciembre" };
  if (!["basic", "starter", "pro"].includes(plan)) return { ok: false, motivo: "El código vale para Basic, Starter y Pro" };
  return { ok: true, codigo: c };
}
// Link PRIVADO de prueba (se manda a mano a quien pide probar): crea el negocio en prueba 14 días SIN tarjeta.
// Dentro, al activar un plan, tiene la promoción prepago (2 meses con 40 % menos + 1 gratis).
// Para cortar el link basta con cambiar o quitar el token de esta lista.
export const PRUEBA_PRIVADA = { tokens: ["prueba-45912baa"], dias: 14 } as const;
export const tokenPruebaPrivada = (t: unknown): boolean => PRUEBA_PRIVADA.tokens.some((x) => x === String(t ?? "").trim());

export const codigoDePrueba = (c: unknown): string | null => PRUEBA.codigos.find((x) => limpiar(x) === limpiar(c)) || null;
export const pruebaVigente = (ahora = new Date()) => ahora.getTime() <= new Date(PRUEBA.hasta).getTime();
export function evaluarPrueba(codigo: unknown, plan: string, periodo: string, ahora = new Date()): EvaluacionPromo {
  const c = codigoDePrueba(codigo);
  if (!c) return { ok: false, motivo: "Ese código no existe" };
  if (!pruebaVigente(ahora)) return { ok: false, motivo: "La promoción terminó el 31 de diciembre" };
  if (!promoAplicaA(plan, periodo)) return { ok: false, motivo: "El código vale para Basic, Starter y Pro con pago mensual" };
  return { ok: true, codigo: c };
}
/** Se muestra el campo del código mientras haya alguna promoción vigente. */
export const algunaPromoVigente = (ahora = new Date()) => promoVigente(ahora) || prepagoVigente(ahora) || pruebaVigente(ahora);

export type EvaluacionPromo = { ok: true; codigo: string } | { ok: false; motivo: string };
export function evaluarPromo(codigo: unknown, plan: string, periodo: string, ahora = new Date()): EvaluacionPromo {
  const c = codigoDePromo(codigo);
  if (!c) return { ok: false, motivo: "Ese código no existe" };
  if (!promoVigente(ahora)) return { ok: false, motivo: "La promoción terminó el 5 de diciembre" };
  if (!promoAplicaA(plan, periodo)) return { ok: false, motivo: "El código vale para Basic, Starter y Pro con pago mensual" };
  return { ok: true, codigo: c };
}

export interface CanjePromo { id: string; fullAmount: number; discountAmount?: number; addonAmount?: number; pausedAt: string | null; resumeAt: string | null; resumedAt: string | null }
export interface RepoPromo {
  marcarPausa(id: string, reanudar: Date): Promise<void>;
  marcarReanudada(id: string): Promise<void>;
  cerrar(id: string): Promise<void>;
}
export interface MpPromo {
  pausar(preapprovalId: string): Promise<boolean>;
  reanudar(preapprovalId: string): Promise<boolean>;
  cambiarMonto(preapprovalId: string, monto: number): Promise<boolean>;
}

const DIA = 86400000;
export const DIAS_MARGEN = 5; // se reanuda estos días después de la fecha del mes gratis
/** Fecha en que habría salido el cobro del mes 3: un mes después del 2.º cobro. */
export function fechaMesGratis(segundoCobro: Date): Date {
  const d = new Date(segundoCobro);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/**
 * Se llama con cada cobro aprobado y a diario desde el cron. `cobros` = cobros aprobados desde que se usó el código.
 * Pausa tras el 2.º, reanuda pasado el mes 3 y, con el 3.er cobro (mes 4), vuelve al precio normal. Repetirlo no duplica nada.
 */
export async function aplicarPromo(
  o: { canje: CanjePromo; cobros: number; segundoCobro: Date | null; esCobroNuevo: boolean; preapprovalId: string; precioNormal: number; ahora?: Date },
  repo: RepoPromo, mp: MpPromo
): Promise<{ cerrado: boolean; avisos: string[] }> {
  const out = { cerrado: false, avisos: [] as string[] };
  const ahora = o.ahora || new Date();
  const gratis = o.segundoCobro ? fechaMesGratis(o.segundoCobro) : null;
  const c = o.canje;

  // Con asistente de WhatsApp (que no tiene descuento) no se pausa: en el mes 3 se cobra solo el asistente y el plan va gratis.
  const extra = c.addonAmount || 0;
  if (extra > 0) {
    const siguiente = o.cobros === PROMO.mesGratis - 1 ? extra : o.cobros === PROMO.mesGratis ? (c.discountAmount || 0) + extra : o.cobros > PROMO.mesGratis ? (o.precioNormal > 0 ? o.precioNormal : c.fullAmount) : null;
    if (siguiente === null) return out;
    if (!(await mp.cambiarMonto(o.preapprovalId, siguiente))) out.avisos.push(`No se pudo cambiar el cobro a $${siguiente.toLocaleString("es-CL")}`);
    else if (o.cobros > PROMO.mesGratis) { await repo.cerrar(c.id); out.cerrado = true; }
    return out;
  }

  if (o.cobros === PROMO.mesGratis - 1 && !c.pausedAt && gratis) {
    if (ahora.getTime() > gratis.getTime() - DIA) out.avisos.push("No se alcanzó a pausar antes del mes 3: si se cobra, hay que devolverlo");
    else if (await mp.pausar(o.preapprovalId)) await repo.marcarPausa(c.id, new Date(gratis.getTime() + DIAS_MARGEN * DIA));
    else out.avisos.push("No se pudo pausar la suscripción para el mes gratis");
  } else if (o.cobros === PROMO.mesGratis - 1 && c.pausedAt && !c.resumedAt && c.resumeAt && ahora.getTime() >= new Date(c.resumeAt).getTime()) {
    if (await mp.reanudar(o.preapprovalId)) await repo.marcarReanudada(c.id);
    else out.avisos.push("No se pudo reanudar la suscripción después del mes gratis");
  }

  if (o.cobros >= PROMO.mesGratis) {
    if (o.esCobroNuevo && o.cobros === PROMO.mesGratis) {
      if (!c.pausedAt) out.avisos.push("El mes 3 se cobró porque no estaba pausada: hay que devolver ese cobro");
      // El cobro del mes 4 llega cerca de un mes después de la fecha gratis; antes de eso, Mercado Pago cobró al reanudar.
      else if (gratis && ahora.getTime() < gratis.getTime() + 20 * DIA) out.avisos.push("Mercado Pago cobró apenas se reanudó: revisar que no se haya cobrado el mes gratis");
    }
    const normal = o.precioNormal > 0 ? o.precioNormal : c.fullAmount;
    if (await mp.cambiarMonto(o.preapprovalId, normal)) { await repo.cerrar(c.id); out.cerrado = true; }
    else out.avisos.push("No se pudo volver al precio normal");
  }
  return out;
}
