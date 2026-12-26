// "¿Me agregas las cejas?": el agente cambia la hora ya tomada al servicio combinado del catálogo (p. ej. «Corte + Cejas»).
// Solo lo hace si no hay dudas: una sola hora, un solo servicio, sin abono, y el combinado cabe en el mismo bloque.
// En cualquier otro caso devuelve null o avisa al equipo; nunca inventa precios.
import { normalizar } from "./faq-fija";

export interface ServicioCatalogo { id: string; nombre: string; precio: number; duracion: number }
export interface CitaConServicio { id: string; servicios: string[]; minutos: number; conAbono: boolean }
export interface OperacionesAgregar {
  /** Horas futuras del teléfono que escribe. */
  citas: () => Promise<CitaConServicio[]>;
  /** Servicios que ofrece el profesional de esa hora, con su precio. */
  catalogo: (citaId: string) => Promise<ServicioCatalogo[]>;
  cambiar: (citaId: string, servicio: ServicioCatalogo) => Promise<boolean>;
}

const PIDE = /\b(?:agreg\w+|anad\w+|sumar\w*|sumen|incluir\w*|incluye\w*|incluyan|ponme|hacer\w* tambien|tambien (?:quiero|quisiera|me gustaria)|cambiar (?:el |mi )?(?:modelo de )?(?:corte|servicio)|cejas? tambien)\b/;
const NO = /\b(?:cuanto|precio|valor|sale|cuesta|no quiero|sin cejas|barba)\b/;

export function pideAgregarCejas(texto: string): boolean {
  if (typeof texto !== "string" || texto.length > 220) return false;
  const t = normalizar(texto).replace(/ñ/g, "n").replace(/[!¡¿?.,;:]+/g, " ").replace(/\s+/g, " ").trim();
  return /\bcejas?\b/.test(t) && PIDE.test(t) && !NO.test(t);
}

const nombre = (s: string) => normalizar(s).replace(/\s*\+\s*/g, "+").replace(/\s+/g, " ").trim();
const pesos = (n: number) => `$${n.toLocaleString("es-CL")}`;

export async function agregarCejas(ops: OperacionesAgregar): Promise<{ texto: string; avisar?: string } | null> {
  const citas = await ops.citas();
  if (!citas.length) return null;
  const aviso = { texto: "¡Claro! Le aviso al equipo para que agregue las cejas a tu hora y te confirme por aquí 🙌", avisar: "quiere agregar cejas a su hora" };
  const c = citas[0];
  if (citas.length !== 1 || c.servicios.length !== 1 || c.conAbono) return aviso;
  if (/cejas/.test(nombre(c.servicios[0]))) return { texto: `Tu hora ya incluye las cejas (${c.servicios[0].trim()}) 🙌` };
  const buscado = `${nombre(c.servicios[0]).replace(/^corte de cabello$/, "corte")}+cejas`;
  const nuevo = (await ops.catalogo(c.id)).find((s) => nombre(s.nombre) === buscado);
  if (!nuevo || nuevo.duracion > c.minutos || !(await ops.cambiar(c.id, nuevo))) return aviso;
  return { texto: `Listo ✅ Cambié tu hora a *${nuevo.nombre.trim()}* por ${pesos(nuevo.precio)}. ¡Te esperamos!` };
}
