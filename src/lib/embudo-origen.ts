// Embudo de la página de reservas por origen de la visita (eventos de la migración 206). Puro.
export const ORIGENES = ["Anuncio pagado", "Instagram / Facebook", "WhatsApp", "Directo u otro"] as const;
export type Origen = (typeof ORIGENES)[number];
export type EventoEmbudo = { visit_id: string; campaign: string | null; campaign_id: string | null; medium: string | null; type: string; label: string | null };

export function origenDeVisita(e: EventoEmbudo): Origen {
  const m = e.medium || "";
  // «paid» sin campaña son visitas antiguas que solo traían fbclid: no eran anuncios.
  if (m === "paid") return e.campaign || e.campaign_id ? "Anuncio pagado" : "Instagram / Facebook";
  if (m === "social" || m.startsWith("organic")) return "Instagram / Facebook";
  if (m === "agente") return "WhatsApp";
  return "Directo u otro";
}

const PASOS = ["service", "datetime", "details", "confirmed"] as const;
export type FilaEmbudo = { nombre: string; visitas: number; service: number; datetime: number; details: number; confirmed: number; mapa: number; web: number };

export function embudoPorOrigen(eventos: EventoEmbudo[]): { origenes: FilaEmbudo[]; variantes: FilaEmbudo[] } {
  const visitas = new Map<string, { origen: Origen; variante: string | null; hechos: Set<string> }>();
  for (const e of eventos) {
    let v = visitas.get(e.visit_id);
    if (!v) visitas.set(e.visit_id, (v = { origen: origenDeVisita(e), variante: null, hechos: new Set() }));
    if (e.type === "view" && e.label) v.variante = e.label;
    if (e.type === "step" && e.label) v.hechos.add(e.label);
    if (e.type === "click" && e.label === "Cómo llegar") v.hechos.add("mapa");
    if (e.type === "click" && e.label === "Sitio web") v.hechos.add("web");
  }
  const todas = Array.from(visitas.values());
  const fila = (nombre: string, grupo: typeof todas): FilaEmbudo => {
    const n = (k: string) => grupo.filter((v) => v.hechos.has(k)).length;
    const [service, datetime, details, confirmed] = PASOS.map(n);
    return { nombre, visitas: grupo.length, service, datetime, details, confirmed, mapa: n("mapa"), web: n("web") };
  };
  return {
    origenes: ORIGENES.map((o) => fila(o, todas.filter((v) => v.origen === o))).filter((f) => f.visitas),
    variantes: ["rapida", "actual"].map((x) => fila(x === "rapida" ? "Pantalla nueva" : "Pantalla actual", todas.filter((v) => v.variante === x))).filter((f) => f.visitas),
  };
}
