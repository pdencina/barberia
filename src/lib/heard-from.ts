// "¿Cómo nos conociste?" (clients.heard_from, migración 208): una sola opción. Sirve para medir publicidad
// aunque no haya etiquetas (UTM): "Dicen venir del anuncio" = anuncio_instagram + reel_lucas.
export const HEARD_FROM: { value: string; label: string }[] = [
  { value: "anuncio_instagram", label: "Anuncio en Instagram" },
  { value: "reel_lucas", label: "Reel de Lucas" },
  { value: "instagram", label: "Instagram (sin anuncio)" },
  { value: "amigo", label: "Recomendado por un amigo" },
  { value: "local", label: "Pasé por el local" },
  { value: "google", label: "Google" },
  { value: "otro", label: "Otro" },
];
export const HEARD_FROM_ADS = ["anuncio_instagram", "reel_lucas"];
export const cleanHeardFrom = (v: unknown): string | null =>
  typeof v === "string" && HEARD_FROM.some((o) => o.value === v) ? v : null;
