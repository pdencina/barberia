// "¿Cómo nos conociste?" (clients.heard_from, migración 208): una sola opción, solo para clientes realmente nuevos.
// Sirve para medir publicidad aunque no haya etiquetas (UTM). Los valores antiguos se siguen aceptando y mostrando en los reportes.
export const HEARD_FROM: { value: string; label: string }[] = [
  { value: "google", label: "Google Maps" },
  { value: "instagram", label: "Instagram (reel o anuncio)" },
  { value: "busque_google", label: "Vi un reel o anuncio y te busqué en Google/Maps" },
  { value: "facebook", label: "Facebook" },
  { value: "amigo", label: "Me recomendaron" },
  { value: "local", label: "Vivo cerca o pasé por afuera" },
  { value: "otro", label: "Otro" },
];
// Valor que ya no se ofrece pero existe en fichas antiguas.
const HEARD_FROM_ANTIGUO: { value: string; label: string }[] = [{ value: "anuncio_instagram", label: "Anuncio en Instagram" }];
export const HEARD_FROM_ADS = ["anuncio_instagram", "busque_google"];
export const heardFromLabel = (v: string | null | undefined): string => [...HEARD_FROM, ...HEARD_FROM_ANTIGUO].find((o) => o.value === v)?.label || "Sin respuesta";
export const cleanHeardFrom = (v: unknown): string | null =>
  typeof v === "string" && [...HEARD_FROM, ...HEARD_FROM_ANTIGUO].some((o) => o.value === v) ? v : null;
