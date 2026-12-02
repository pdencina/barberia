// Asistente de WhatsApp: adicional de la suscripción (Basic, Starter y Pro). Precios netos, IVA aparte.
// No lleva descuento anual ni de promociones: siempre se cobra completo.
export const ASISTENTES = {
  wa130: { nombre: "Asistente 130", neto: 9990, confirmaciones: 130 },
  wa350: { nombre: "Asistente 350", neto: 15000, confirmaciones: 350 },
  // Agente de WhatsApp con IA para Basic y Starter (en Pro o superior viene incluido). Nico, 2 dic. 2026: $16.490 neto + IVA al mes.
  agente: { nombre: "Agente WhatsApp", neto: 16490, confirmaciones: 350 },
} as const;
export type Asistente = keyof typeof ASISTENTES;
/** false mientras el asistente se está construyendo: no se ofrece ni se cobra en compras nuevas. Para volver a venderlo, poner true. */
export const ASISTENTE_EN_VENTA: boolean = false;

export const esAsistente = (v: unknown): v is Asistente => typeof v === "string" && Object.prototype.hasOwnProperty.call(ASISTENTES, v);
export const mensualAsistente = (a: unknown) => (esAsistente(a) ? Math.round(ASISTENTES[a].neto * 1.19) : 0);
/** Lo que suma al cobro: un mes, o doce en el plan anual. */
export const montoAsistente = (a: unknown, periodo: string) => mensualAsistente(a) * (periodo === "annual" ? 12 : 1);

/** Lo que el asistente del negocio suma a su cobro. Sin asistente (o sin la migración 194) es 0. */
export async function montoAsistenteDeNegocio(sb: any, tenantId: string, periodo: string): Promise<number> {
  const { data, error } = await sb.from("tenants").select("whatsapp_addon").eq("id", tenantId).maybeSingle();
  if (error) {
    if (["42703", "PGRST204"].includes(error.code)) return 0;
    throw new Error(error.message); // ante cualquier otra falla no se cobra de menos
  }
  return montoAsistente(data?.whatsapp_addon, periodo);
}
