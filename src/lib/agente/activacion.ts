// Activación guiada: qué tiene listo cada negocio para encender su agente, qué le falta, y qué se le sugiere según su rubro. Puro, sin red.
// Nada se inventa: lo que falta se dice, y las sugerencias traen [corchetes] que el negocio completa antes de activarlas.
import type { DatosFaq } from "./faq-fija";

export type Rubro = "barberia" | "manicure" | "salud" | "general";
/** Por la categoría del negocio y, si no la tiene, por los nombres de sus servicios. */
export function rubroDe(categoria: string | null | undefined, servicios: readonly { nombre: string }[]): Rubro {
  const deTexto = (t: string): Rubro | null => (/kine|salud|fisio|psico|nutri|dental|medic|clinic/i.test(t) ? "salud" : /manicur|u[nñ]as|pedicur|nail|esmalt/i.test(t) ? "manicure" : /barber|peluquer|\bcortes?\b|\bbarba\b/i.test(t) ? "barberia" : null);
  const porCategoria = categoria ? deTexto(categoria) : null; if (porCategoria) return porCategoria;
  const votos = new Map<Rubro, number>();
  for (const s of servicios) { const r = deTexto(s.nombre); if (r) votos.set(r, (votos.get(r) ?? 0) + 1); }
  return Array.from(votos).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "general";
}

export interface Sugerida { titulo: string; claves: string; respuesta: string }
const DE_RUBRO: Record<Rubro, Sugerida[]> = {
  barberia: [
    { titulo: "Cortes para mujeres o niños", claves: "mujeres, ninos, niños, menores", respuesta: "Atendemos [mujeres / niños desde X años]. Puedes ver el servicio y agendar aquí: [link de reserva]" },
    { titulo: "Productos que venden", claves: "cera, polvo texturizador, productos, venden", respuesta: "Vendemos [marcas y productos]. Consulta precios y stock en el local." },
  ],
  manicure: [
    { titulo: "Retiro de esmaltado", claves: "retiro, retirar esmalte, sacar el esmaltado, traigo esmalte", respuesta: "El retiro [está incluido / cuesta $X]. Si vienes con esmaltado de otro lugar, [detalle]." },
    { titulo: "Diseños", claves: "diseño, disenos, nail art, decoracion", respuesta: "Los diseños [van incluidos / cuestan desde $X]. Puedes mandarnos una foto de referencia por aquí." },
    { titulo: "Garantía del esmaltado", claves: "garantia, se me salio, se quebro", respuesta: "Tienes [X días] de garantía. [Detalle de qué cubre]." },
  ],
  salud: [
    { titulo: "Isapre y Fonasa", claves: "isapre, fonasa, bono, reembolso, convenio", respuesta: "[Atendemos / No atendemos] por Fonasa e Isapre. [Detalle de bonos o reembolsos]." },
    { titulo: "Orden médica", claves: "orden medica, receta, derivacion", respuesta: "[Sí / No] necesitas orden médica. [Detalle]." },
    { titulo: "Qué llevar a la sesión", claves: "que llevo, que ropa, examenes", respuesta: "Ven con [ropa cómoda] y trae [exámenes o informes que tengas]." },
  ],
  general: [],
};
export const sugeridasDeRubro = (r: Rubro) => DE_RUBRO[r];
/** Nombres de botón que suelen servir en ese rubro (hasta 24 letras). La respuesta la escribe el negocio. */
export const BOTONES_SUGERIDOS: Record<Rubro, string[]> = {
  barberia: ["Precios y horarios", "Promociones"], manicure: ["Precios y horarios", "Diseños y cuidados"], salud: ["Precios y horarios", "Isapre y Fonasa", "Cómo prepararme"], general: ["Precios y horarios"],
};

export interface Paso { clave: string; titulo: string; listo: boolean; detalle: string; /** Sin esto el agente no puede funcionar bien. */ necesario: boolean; enlace?: string }
export interface EstadoAgente { conectado: boolean; encendido: boolean; preguntas: number; pendientes: number; contexto: number; ia: boolean }
export function pasosDeActivacion(datos: DatosFaq | null, e: EstadoAgente): Paso[] {
  const servicios = (datos?.servicios ?? []).filter((s) => !s.interno), conPrecio = servicios.filter((s) => typeof s.precio === "number" && s.precio > 0), profesionales = (datos?.profesionales ?? []).filter((p) => p.id);
  const abiertos = (datos?.horario ?? []).filter((h) => !h.cerrado && h.abre && h.cierra).length || Math.max(0, ...(datos?.sucursales ?? []).map((s) => s.horario.filter((h) => !h.cerrado && h.abre && h.cierra).length));
  const direccion = datos?.negocio.direccion || (datos?.sucursales ?? []).find((s) => s.direccion)?.direccion;
  const n = (c: number, uno: string, varios: string) => `${c} ${c === 1 ? uno : varios}`;
  return [
    { clave: "servicios", titulo: "Servicios y precios", necesario: true, listo: conPrecio.length > 0, enlace: "/dashboard/servicios", detalle: !servicios.length ? "Agrega al menos un servicio con su precio." : conPrecio.length < servicios.length ? `${n(conPrecio.length, "servicio", "servicios")} con precio. A ${servicios.length - conPrecio.length} le falta: el agente no lo dirá.` : `${n(conPrecio.length, "servicio", "servicios")} con precio.` },
    { clave: "horario", titulo: "Horario de atención", necesario: true, listo: abiertos > 0, enlace: "/dashboard/configuracion/horarios", detalle: abiertos ? `Atiendes ${n(abiertos, "día", "días")} a la semana.` : "Carga tus días y horas." },
    { clave: "profesionales", titulo: "Quién atiende", necesario: true, listo: profesionales.length > 0, enlace: "/dashboard/barberos", detalle: profesionales.length ? `${n(profesionales.length, "persona recibe", "personas reciben")} reservas.` : "Agrega a quien recibe reservas." },
    { clave: "direccion", titulo: "Dirección", necesario: false, listo: !!direccion, enlace: "/dashboard/configuracion", detalle: direccion ? String(direccion) : "Sin dirección, el agente no puede decir cómo llegar." },
    { clave: "preguntas", titulo: "Preguntas frecuentes", necesario: false, listo: e.preguntas > 0, detalle: e.preguntas ? `${n(e.preguntas, "respuesta activa", "respuestas activas")}${e.pendientes ? `, ${e.pendientes} por completar` : ""}.` : e.pendientes ? `Tienes ${e.pendientes} por completar.` : "Carga las sugeridas de tu rubro y completa lo que está entre [corchetes]." },
    { clave: "ia", titulo: "Inteligencia artificial", necesario: false, listo: e.ia, detalle: e.ia ? "Encendida: entiende mensajes con otras palabras." : e.contexto >= 200 ? "Lista para encender en «Avanzado (IA)»." : "Opcional. Sin ella el agente responde con tus datos y botones." },
    { clave: "conectado", titulo: "WhatsApp conectado", necesario: true, listo: e.conectado, enlace: "/dashboard/configuracion", detalle: e.conectado ? (e.encendido ? "Conectado y respondiendo." : "Conectado, con el agente apagado.") : "Todavía no. Puedes dejar todo listo y probarlo aquí abajo." },
  ];
}
export const faltanNecesarios = (p: readonly Paso[]) => p.filter((x) => x.necesario && !x.listo);
