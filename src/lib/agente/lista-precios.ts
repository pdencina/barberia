// Lista de precios ordenada por grupos, con el catálogo real y sin IA: "¿y los precios?", opción "Precios y horarios" del menú.
import type { DatosFaq } from "./faq-fija";
import { normalizar } from "./faq-fija";

const PIDE_LISTA = /^(?:(?:hola|holi|buenas|buenos dias|buenas tardes|buenas noches) )*(?:y )?(?:(?:me (?:das|dan|puedes dar|podrias dar|envias|mandas|dices|puedes enviar)|quiero(?: saber| ver)?|quisiera(?: saber| ver)?|necesito(?: saber)?|cuales son|tienen|que|dame|ver|saber|muestrame) )?(?:(?:la |una )?lista de |todos )?(?:(?:los|las|sus|tus) )?(?:precios|valores|tarifas)(?: (?:tienen|manejan|son|hay))?(?: (?:de (?:los |sus )?(?:cortes|servicios|la barberia)))?(?: (?:por favor|porfa|porfavor|plis))?$/;
const limpio = (t: string) => normalizar(t).replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
/** Pide los precios en general, sin nombrar un servicio. */
export const pideListaDePrecios = (texto: string): boolean => texto.length <= 120 && PIDE_LISTA.test(limpio(texto));

const peso = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const QUIMICO = /\b(color|visos|mechas|balayage|rizos?|permanentes?|ondulacion(?:es)?|decoloracion|alisado|platinado)\b/;
const GRUPOS: { titulo: string; es: (n: string) => boolean }[] = [
  { titulo: "Color y rizos", es: (n) => QUIMICO.test(n) },
  { titulo: "Corte + barba", es: (n) => /\bcorte\b/.test(n) && /\bbarba\b/.test(n) },
  { titulo: "Cortes", es: (n) => /\bcortes?\b/.test(n) },
  { titulo: "Barba y cejas", es: (n) => /\b(barba|cejas?|bigote|afeitado)\b/.test(n) },
  { titulo: "Otros servicios", es: () => true },
];
const ORDEN = ["Cortes", "Corte + barba", "Barba y cejas", "Color y rizos", "Otros servicios"];
const MAX_FILAS = 24;
const raices = (n: string) => n.split(" ").filter((w) => w.length > 3).map((w) => w.replace(/s$/, ""));

export function listaDePrecios(datos: DatosFaq | null): string | null {
  // Los servicios con el nombre de un profesional ("Corte Tijeras Nicolas") son sus precios propios: no van en la lista general.
  const nombres = (datos?.profesionales ?? []).map((p) => ({ completo: p.nombre.trim(), palabras: limpio(p.nombre).split(" ").filter((w) => w.length >= 4) }));
  const propios = new Set<string>();
  const vistos = new Map<string, { nombre: string; clave: string; min: number; max: number }>();
  for (const s of datos?.servicios ?? []) {
    if (!s || s.interno || typeof s.nombre !== "string" || typeof s.precio !== "number" || !Number.isFinite(s.precio) || s.precio <= 0) continue;
    const clave = limpio(s.nombre);
    if (!clave || /\b(abono|curso|cursos|test|prueba)\b/.test(clave)) continue;
    const duenos = nombres.filter((n) => n.palabras.some((w) => clave.split(" ").includes(w)));
    if (duenos.length) { if (duenos.length === 1) propios.add(duenos[0].completo); continue; }
    const v = vistos.get(clave);
    if (v) { v.min = Math.min(v.min, s.precio); v.max = Math.max(v.max, s.precio); }
    else vistos.set(clave, { nombre: s.nombre.replace(/\s+/g, " ").replace(/[\s.]+$/, "").trim(), clave, min: s.precio, max: s.precio });
  }
  const todos = Array.from(vistos.values());
  // El mismo trabajo cargado con dos nombres ("Permanente de rizos" y "Rizos/Ondulación permanentes") sale una vez.
  const filas = todos.filter((a) => !(QUIMICO.test(a.clave) && todos.some((b) => b !== a && b.min === a.min && b.max === a.max && raices(b.clave).length > raices(a.clave).length && raices(a.clave).every((w) => raices(b.clave).includes(w)))));
  if (!filas.length || filas.length > MAX_FILAS) return null;
  filas.sort((a, b) => a.min - b.min);
  // Los grupos son de peluquería: en otro rubro ("esmaltado permanente") confunden, así que va una sola lista.
  const depeluqueria = filas.some((f) => /\b(?:cortes?|barba)\b/.test(f.clave));
  const grupos = new Map<string, string[]>();
  for (const f of filas) {
    const g = depeluqueria ? GRUPOS.find((x) => x.es(f.clave))!.titulo : "Otros servicios";
    grupos.set(g, [...(grupos.get(g) ?? []), `• ${f.nombre}: ${f.max > f.min ? "desde " : ""}*$${peso.format(f.min)}*`]);
  }
  const partes = ORDEN.filter((t) => grupos.has(t)).map((t) => `${grupos.size > 1 ? `*${t}*` : "*Precios*"}\n${grupos.get(t)!.join("\n")}`);
  if (propios.size === 1) partes.push(`${Array.from(propios)[0]} tiene precios propios. Pregúntame y te los digo.`);
  else if (propios.size > 1) partes.push("Algunos profesionales tienen precios propios. Pregúntame y te los digo.");
  return partes.join("\n\n");
}
