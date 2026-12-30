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
/** «Sí», «dale», «sí quiero»: solo vale como permiso si lo último que se le dijo fue la pregunta de la promo. */
export const diceQueSi = (texto: string) => /^(si+|sí+|sipo|dale|ya|ok|okey|claro|bueno)([ ,]+(quiero|porfa|porfavor|por favor|dale|envia\w*|envía\w*|manda\w*|mánda\w*|gracias))*$/i.test(texto.replace(/[^a-záéíóúñ ,]/gi, " ").replace(/ +/g, " ").trim());
/** «¿Tienen descuento?», «la promo»: no la cotización de herramientas. */
export const pidePromoCurso = (texto: string) => /\b(promo\w*|ofertas?|descuentos?|rebaja)\b/i.test(texto) && !/\b(no|sin)\b|herramient|m[aá]quin|\bkit\b|tijera|implemento/i.test(texto);
/** Va bajo los datos para transferir mientras dura la oferta: esos datos hablan del abono y la oferta se paga completa. */
export const NOTA_TRANSFERENCIA_PROMO = "🔥 Para la oferta de *$349.000* (hasta el 31 de diciembre) se transfiere el *total*, sin abono.";

// ---------- después de la promo: se paga completa, por transferencia o en efectivo en el local (Nico, 30 dic. 2026)
const plano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** ¿Quiere pagar o inscribirse? Lo que ya pagó (comprobante) sigue el camino normal. */
export const quierePagar = (texto: string) => { const t = plano(texto); return !/\bya (pague|transferi|abone|deposite)\b|comprobante/.test(t) && /\b(pag(o|a|ar|arlo|ando)|transfer\w*|deposit\w*|efectivo|abon(o|ar)|inscri\w+|matricul\w+|reserv\w+|tarjeta|credito|debito|cuotas?)\b/.test(t); };
export function textoPagoPromo(banco: string, texto: string): string {
  const tarjeta = /\b(tarjeta|credito|debito|cuotas?)\b/.test(plano(texto)) ? "Con tarjeta no aplica la oferta: ahí es el valor normal, $390.000, en https://www.estudiolevels.cl/cursos\n\n" : "";
  return `${tarjeta}🔥 *Oferta $349.000* (hasta el 31 de diciembre): se paga completa, por transferencia o en efectivo en el local.\n\n🏦 *Datos para transferir:*\n${banco}\n\nEnvíanos el comprobante por aquí con tu nombre completo y dejamos tu cupo reservado 🙌\n\n💵 En efectivo: Juan de Dios Malebrán 1889, Puente Alto.`;
}
/** Respuesta a «¿Comienzas desde cero o ya has cortado antes?», la pregunta con que termina la promo. null = dijo otra cosa. */
export function respuestaExperiencia(texto: string): string | null {
  const t = plano(texto), cierre = "\n\n¿Quieres asegurar tu cupo? Escribe *transferencia* y te paso los datos, o págalo en efectivo en el local.";
  if (t.includes("?")) return null;
  if (/\bdesde (cero|0)\b|\bde cero\b|\bnunca\b|\bprimera vez\b|\bno (he cortado|se cortar|tengo experiencia)\b/.test(t)) return `¡Perfecto! 🙌 El curso está pensado para partir desde cero: practicas primero en cabezal y desde la clase 6 con modelos reales.${cierre}`;
  if (/\b(he cortado|ya (se )?cort\w+|corto (el )?pelo|tengo (algo de |un poco de )?experiencia)\b/.test(t)) return `¡Buenísimo! 🙌 Te sirve para ordenar la técnica y sumar práctica: desde la clase 6 trabajas con modelos reales.${cierre}`;
  return null;
}
