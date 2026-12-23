// Mensajes de una sola palabra: en vez de adivinar o pasar al equipo, se pregunta qué necesita.
import { normalizar } from "./faq-fija";

export const TEXTO_PEDIR_DETALLE = "Disculpa, no te entendí bien 🙏 ¿Me cuentas un poco más qué necesitas?";
const limpio = (t: string) => normalizar(t).replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();

/** Una sola palabra escrita con letras ("Dice", "Eso"). */
export const esPalabraSuelta = (texto: string) => /^[a-zñ]{2,15}$/.test(limpio(texto));

/** El cliente responde solo el nombre del profesional a la confirmación de su hora ("Enzo"): no está pidiendo horas. */
export function nombreTrasSuHora(texto: string, ultimoAgente: string | null, profesionales: { nombre: string }[]): string | null {
  const t = limpio(texto);
  if (!t || !ultimoAgente || !/\btu hora\b/i.test(ultimoAgente) || !/agendada|confirm/i.test(ultimoAgente)) return null;
  const ultimo = limpio(ultimoAgente);
  const p = profesionales.find((x) => { const n = limpio(x.nombre); return (t === n || t === n.split(" ")[0]) && ultimo.includes(n); });
  if (!p) return null;
  return `¿Querías agendar otra hora con *${p.nombre}*, o es sobre la hora que ya tenías? Cuéntame y te ayudo 🙌`;
}
