// Agrupa el origen de un cliente realmente nuevo en los canales del reporte. Prioridad: lo que respondió la persona
// («¿Cómo nos conociste?»); si no respondió, las etiquetas del anuncio (utm) y, al final, el origen con que se creó la ficha.
export const CANALES = ["Anuncio Meta", "Google Maps", "Instagram / Facebook", "Vecinos", "Recomendación", "Otro", "Sin respuesta"] as const;
export type Canal = (typeof CANALES)[number];

export function canalDe(f: { heard_from?: string | null; utm_source?: string | null; utm_medium?: string | null; acquisition_source?: string | null }): Canal {
  const u = String(f.utm_source || "").toLowerCase();
  const redMeta = ["ig", "instagram", "fb", "facebook", "meta"].includes(u);
  // Anuncio pagado: solo si el enlace lo dice (utm_medium=paid). Manda sobre lo que respondió la persona.
  if (redMeta && f.utm_medium === "paid") return "Anuncio Meta";
  switch (f.heard_from) {
    case "google": return "Google Maps";
    case "instagram": case "anuncio_instagram": case "busque_google": case "facebook": return "Instagram / Facebook";
    case "local": return "Vecinos";
    case "amigo": return "Recomendación";
    case "otro": return "Otro";
  }
  if (redMeta) return "Instagram / Facebook";
  const a = f.acquisition_source;
  if (a === "google_maps") return "Google Maps";
  if (a === "instagram" || a === "facebook" || a === "influencer") return "Instagram / Facebook";
  if (a === "walk_in") return "Vecinos";
  if (a === "referral") return "Recomendación";
  return "Sin respuesta";
}

/** Lunes de la semana (AAAA-MM-DD) de una fecha. */
export function lunesDe(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // lunes = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
