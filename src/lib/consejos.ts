// «Consejos» del Inicio (antes una ventana que salía todos los días). Reglas puras; lo visto y lo descartado se recuerda en la cuenta.
import type { PasoConfig } from "@/lib/configuracion-inicial";

export const DIAS_NEGOCIO_NUEVO = 7;
export interface PreferenciasConsejos { popupVisto: boolean; ocultos: string[] }

/** La ventana sale UNA sola vez, y solo en un negocio recién creado (los antiguos ya la vieron). */
export function mostrarVentana(o: { vista: boolean; creado: string | null | undefined; pendientes: number; ahora?: number }): boolean {
  if (o.vista || o.pendientes === 0 || !o.creado) return false;
  const edad = (o.ahora ?? Date.now()) - new Date(o.creado).getTime();
  return edad >= 0 && edad <= DIAS_NEGOCIO_NUEVO * 86400_000;
}

/** Pendientes de la lista, separando los que la persona dijo que no quiere ver más. */
export function repartirConsejos(pasos: PasoConfig[], manuales: string[], ocultos: string[]) {
  const pendientes = pasos.filter((p) => !(p.hecho || (p.manual && manuales.includes(p.id))));
  return { activos: pendientes.filter((p) => !ocultos.includes(p.id)), descartados: pendientes.filter((p) => ocultos.includes(p.id)) };
}
