// Promoción vigente del curso (imagen de Nico, 29 dic. 2026). Pasada la fecha deja de ofrecerse sola; para otra promo se cambia aquí.
import { ahoraChile } from "./disponibilidad";

export const PROMO_HASTA = "2026-12-31";
export const promoCursoVigente = (ahora: number) => ahoraChile(ahora).fecha <= PROMO_HASTA;
export const ARCHIVO_PROMO = {
  clave: "promo-curso", ruta: "src/lib/agente/archivos/levels/promo-curso.jpg", nombre: "Promo curso de barbería.jpg", mime: "image/jpeg",
  caption: "🎁 *Últimos 3 cupos con descuento: $349.000* pagando en efectivo o transferencia. Oferta hasta el *31 de diciembre*.\n\nResérvalo con el abono de *$100.000*. Escribe *transferencia* y te paso los datos 🙌",
};
/** «¿Tienen descuento?», «la promo»: no la cotización de herramientas. */
export const pidePromoCurso = (texto: string) => /\b(promo\w*|ofertas?|descuentos?|rebaja)\b/i.test(texto) && !/\b(no|sin)\b|herramient|m[aá]quin|\bkit\b|tijera|implemento/i.test(texto);
