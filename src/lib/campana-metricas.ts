// Métricas de una campaña del negocio: visitas, tiempo, pasos, botones, dispositivos y reservas. Puro: se prueba sin base.
import { horaChile } from "@/lib/embudo";

export type EventoReserva = { visit_id: string; campaign: string | null; campaign_id: string | null; type: string; label: string | null; value: number | null; device: string | null; browser: string | null; city: string | null; created_at: string };
export type CitaCampana = { status: string; client_id: string | null; ad_attribution: Record<string, string> | null; date?: string };
export type CampanaRef = { slug: string; meta_id?: string };

export const ETIQUETA_PASO_RESERVA: Record<string, string> = {
  barber: "Eligiendo profesional", service: "Eligiendo servicio", datetime: "Eligiendo día y hora", details: "Escribiendo sus datos", confirmed: "Reservaron",
};
const ORDEN = ["barber", "service", "datetime", "details", "confirmed"];

export function esDeCampana(c: CampanaRef, campaign?: string | null, campaignId?: string | null) {
  return (!!campaign && campaign === c.slug) || (!!c.meta_id && !!campaignId && campaignId === c.meta_id);
}

const top = (m: Map<string, number>, n = 6) => Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, n).map(([nombre, cantidad]) => ({ nombre, cantidad }));
const inc = (m: Map<string, number>, k: string, v = 1) => m.set(k, (m.get(k) || 0) + v);

export function metricasCampana(eventos: EventoReserva[], citas: CitaCampana[], clientesNuevos: number) {
  const visitas = new Set<string>();
  const tiempo = new Map<string, number>();
  const pasos = new Map<string, Set<string>>();
  const clics = new Map<string, number>();
  const primero = new Map<string, EventoReserva>();
  const horas = Array.from({ length: 24 }, (_, h) => ({ hora: h, visitas: 0 }));
  const porDia = new Map<string, number>();
  for (const e of eventos) {
    visitas.add(e.visit_id);
    if (!primero.has(e.visit_id)) primero.set(e.visit_id, e);
    if (e.type === "time" && e.value) inc(tiempo, e.visit_id, e.value);
    if (e.type === "step" && e.label) { if (!pasos.has(e.label)) pasos.set(e.label, new Set()); pasos.get(e.label)!.add(e.visit_id); }
    if (e.type === "click" && e.label) inc(clics, e.label);
    if (e.type === "view") { horas[horaChile(e.created_at).hora].visitas++; inc(porDia, e.created_at.slice(0, 10)); }
  }
  const tiempos = Array.from(tiempo.values()).sort((a, b) => a - b);
  const promedio = tiempos.length ? Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length) : 0;
  const mediana = tiempos.length ? tiempos[Math.floor(tiempos.length / 2)] : 0;
  const interactuaron = new Set(eventos.filter((e) => e.type === "click" || (e.type === "step" && e.label !== "barber")).map((e) => e.visit_id));
  const rebote = visitas.size ? Math.round(((visitas.size - Array.from(visitas).filter((v) => interactuaron.has(v)).length) / visitas.size) * 100) : 0;

  const reservas = citas.length;
  const embudo = [{ paso: "visit", etiqueta: "Entraron", visitas: visitas.size },
    ...ORDEN.map((p) => ({ paso: p, etiqueta: ETIQUETA_PASO_RESERVA[p], visitas: pasos.get(p)?.size || 0 }))];
  // "Reservaron" sale de las citas reales (más confiable que el paso de la pantalla).
  embudo[embudo.length - 1].visitas = Math.max(embudo[embudo.length - 1].visitas, reservas);

  const dev = new Map<string, number>(), nav = new Map<string, number>(), ciu = new Map<string, number>();
  for (const e of Array.from(primero.values())) { inc(dev, e.device || "desconocido"); inc(nav, e.browser || "desconocido"); inc(ciu, e.city || "desconocida"); }

  return {
    visitas: visitas.size,
    tiempoPromedio: promedio, tiempoMediana: mediana, sinInteraccion: rebote,
    reservas, atendidas: citas.filter((c) => c.status === "completed").length, canceladas: citas.filter((c) => c.status === "cancelled").length,
    clientesNuevos,
    conversion: visitas.size ? Math.round((reservas / visitas.size) * 1000) / 10 : 0,
    embudo, botones: top(clics, 10), dispositivos: top(dev, 4), navegadores: top(nav, 4), ciudades: top(ciu, 5),
    horas, porDia: Array.from(porDia.entries()).sort().map(([dia, visitas]) => ({ dia, visitas })),
  };
}
