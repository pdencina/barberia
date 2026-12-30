// Promoción vigente del curso (imagen de Nico, 29 dic. 2026). Pasada la fecha deja de ofrecerse sola; para otra promo se cambia aquí.
import { ahoraChile } from "./disponibilidad";

export const PROMO_HASTA = "2026-12-31";
export const promoCursoVigente = (ahora: number) => ahoraChile(ahora).fecha <= PROMO_HASTA;
export const ARCHIVO_PROMO = {
  clave: "promo-curso", ruta: "src/lib/agente/archivos/levels/promo-curso.jpg", nombre: "Promo curso de barbería.jpg", mime: "image/jpeg",
  // Texto de Nico (30 dic. 2026). La leyenda de una imagen admite hasta 1000 caracteres.
  caption: `¡Hola! 👋 Soy Nicolás, encargado del Curso de Barbería de Estudio Levels. Feliz de acompañarte y resolver tus dudas.
En este curso aprenderás desde lo básico: comienzas practicando en cabezal técnico y desde la clase 6 trabajas con modelos reales ✂️

📅 Partimos el lunes 4 de enero
* 11 clases: 1 online y 10 presenciales
* Martes y miércoles, de 19:00 a 22:30
* Primera clase online: lunes 4, de 20:15 a 22:30
📍 Puente Alto, Estudio Levels.

💳 Valor normal: $390.000, pagando con débito o crédito.

🔥 ¡Aprovecha esta oportunidad! Hasta el 31 de diciembre puedes tomar el curso por $349.000.
⚠️ Precio de oferta válido realizando el pago completo (sin abono), pagando en efectivo o transferencia.
⏳ Quedan solo 3 cupos disponibles.

Aquí puedes ver la malla y todo lo que aprenderás 📄
https://www.estudiolevels.cl/malla-curso-barberia.pdf

Cuéntame, ¿Comienzas desde cero o ya has cortado antes?`,
};
/** «¿Tienen descuento?», «la promo»: no la cotización de herramientas. */
export const pidePromoCurso = (texto: string) => /\b(promo\w*|ofertas?|descuentos?|rebaja)\b/i.test(texto) && !/\b(no|sin)\b|herramient|m[aá]quin|\bkit\b|tijera|implemento/i.test(texto);
/** Va bajo los datos para transferir mientras dura la oferta: esos datos hablan del abono y la oferta se paga completa. */
export const NOTA_TRANSFERENCIA_PROMO = "🔥 Para la oferta de *$349.000* (hasta el 31 de diciembre) se transfiere el *total*, sin abono.";
