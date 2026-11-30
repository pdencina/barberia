// Encuadre de la portada (banner) de la página de reservas: qué parte de la foto se ve, aparte para celular y PC.
// Se guarda en platform_settings («banner:<negocio>») junto a la dirección de la foto: si cambian la foto, vuelve al centro.
export interface Encuadre { x: number; y: number; zoom: number } // x, y: 0-100 % · zoom: 100-300 %
export interface AjusteBanner { movil: Encuadre; pc: Encuadre }

export const ZOOM_MAX = 300;
export const CENTRADO: Encuadre = { x: 50, y: 50, zoom: 100 };
export const claveBanner = (tenantId: string) => `banner:${tenantId}`;

export function normalizarEncuadre(v: any): Encuadre {
  const n = (x: unknown, def: number, min: number, max: number) => (x === null || x === "" || !Number.isFinite(Number(x)) ? def : Math.min(max, Math.max(min, Math.round(Number(x) * 10) / 10)));
  return { x: n(v?.x, 50, 0, 100), y: n(v?.y, 50, 0, 100), zoom: n(v?.zoom, 100, 100, ZOOM_MAX) };
}

/** Lo guardado solo vale para la misma foto. */
export function ajusteDeBanner(guardado: any, url: string | null | undefined): AjusteBanner {
  const sirve = !!url && guardado?.url === url;
  return { movil: normalizarEncuadre(sirve ? guardado.movil : null), pc: normalizarEncuadre(sirve ? guardado.pc : null) };
}

export async function leerAjusteBanner(sb: any, tenantId: string, url: string | null | undefined): Promise<AjusteBanner> {
  if (!url) return ajusteDeBanner(null, url);
  const { data } = await sb.from("platform_settings").select("value").eq("key", claveBanner(tenantId)).maybeSingle();
  return ajusteDeBanner(data?.value, url);
}

export const estiloEncuadre = (e: Encuadre) => ({ objectPosition: `${e.x}% ${e.y}%`, transformOrigin: `${e.x}% ${e.y}%`, transform: `scale(${e.zoom / 100})` });
