// Lo ÚNICO que la IA de Oti puede pedir. «lee» se hace al tiro; «propone» solo arma una propuesta: se ejecuta cuando la persona dice que sí.
// Cada rol recibe solo sus herramientas, y el servidor lo vuelve a revisar al usarlas. Pura.
export type RolOti = "super_admin" | "admin" | "receptionist" | "barber";
export const esRolOti = (r: unknown): r is RolOti => r === "super_admin" || r === "admin" || r === "receptionist" || r === "barber";
const TODOS: RolOti[] = ["super_admin", "admin", "receptionist", "barber"];
const ADMIN: RolOti[] = ["super_admin", "admin"];

export interface Herramienta { nombre: string; tipo: "lee" | "propone" | "cierra"; roles: RolOti[]; descripcion: string; campos: Record<string, any>; obligatorios: string[] }
const texto = (description: string, extra: object = {}) => ({ type: "string", description, ...extra });
const FECHA = (d: string) => texto(`${d}, formato AAAA-MM-DD`);
const HORA = (d: string) => texto(`${d}, 24 horas, formato HH:MM`);
const PROF = "Nombre del profesional tal como aparece en EQUIPO, o «yo» si es quien escribe";
const lista = (description: string) => ({ type: "array", items: { type: "string" }, description });

export const HERRAMIENTAS: Herramienta[] = [
  { nombre: "ver_agenda", tipo: "lee", roles: TODOS, descripcion: "Lista las citas entre dos fechas (con cliente, profesional, servicio y estado) y entrega la referencia de cada una (C1, C2…). Úsala para responder sobre citas y SIEMPRE antes de mover, cancelar o marcar una cita.",
    campos: { desde: FECHA("Primer día"), hasta: FECHA("Último día (igual a «desde» si es un solo día)"), profesional: texto(`${PROF}. No lo pongas si es de todos`) }, obligatorios: ["desde", "hasta"] },
  { nombre: "horas_libres", tipo: "lee", roles: TODOS, descripcion: "Horas que se pueden reservar un día. Úsala si preguntan por huecos o disponibilidad, o si falta la hora para agendar.",
    campos: { fecha: FECHA("Día"), profesional: texto(`${PROF}. No lo pongas si da lo mismo quién`), servicio: texto("Nombre del servicio, si se sabe (cambia la duración)") }, obligatorios: ["fecha"] },
  { nombre: "buscar_cliente", tipo: "lee", roles: TODOS, descripcion: "Busca la ficha de un cliente por nombre, teléfono o correo. Entrega su referencia (K1…), visitas, última visita y próximas citas (con referencia C). Úsala antes de agendarle a alguien y cuando nombren a un cliente sin decir el día de su cita.",
    campos: { buscar: texto("Nombre, teléfono o correo (las etiquetas como {{tel1}} se pueden usar tal cual)") }, obligatorios: ["buscar"] },
  { nombre: "ver_bloqueos", tipo: "lee", roles: TODOS, descripcion: "Bloqueos (horas o días cerrados) de un profesional, con referencia (B1…). Úsala siempre antes de quitar un bloqueo.",
    campos: { profesional: texto(PROF), desde: FECHA("Primer día"), hasta: FECHA("Último día") }, obligatorios: ["profesional", "desde", "hasta"] },
  { nombre: "buscar_ayuda", tipo: "lee", roles: TODOS, descripcion: "Busca en la guía de re-booking cómo se hace algo en el sistema o dónde está. Úsala cuando pregunten cómo o dónde, o cuando ninguna otra herramienta sirva para lo que piden.",
    campos: { pregunta: texto("Lo que quiere saber o hacer, en pocas palabras") }, obligatorios: ["pregunta"] },
  { nombre: "ver_cifras", tipo: "lee", roles: ADMIN, descripcion: "Ventas del negocio en un período. dinero = total vendido; servicios = cuántos servicios se hicieron; ranking = quién atendió más; promedio_dia = promedio por día; dias = días más flojos o más fuertes; consejos = cómo vender más. Para comparar dos períodos, úsala dos veces.",
    campos: { metrica: texto("Qué calcular", { enum: ["dinero", "servicios", "ranking", "promedio_dia", "dias", "consejos"] }), desde: FECHA("Primer día"), hasta: FECHA("Último día"), profesional: texto(PROF), medio: texto("Medio de pago", { enum: ["cash", "debit_card", "credit_card", "transfer"] }), orden: texto("Solo con metrica = dias", { enum: ["flojo", "fuerte"] }) }, obligatorios: ["metrica", "desde", "hasta"] },
  { nombre: "revisar_reservas", tipo: "lee", roles: ADMIN, descripcion: "Revisa por qué los clientes no pueden reservar en línea y dice qué encontró.", campos: {}, obligatorios: [] },
  { nombre: "ver_notas", tipo: "lee", roles: ADMIN, descripcion: "Notas y recordatorios propios de quien escribe.", campos: {}, obligatorios: [] },

  { nombre: "agendar_cita", tipo: "propone", roles: TODOS, descripcion: "Propone una cita nueva. Necesita cliente, profesional, fecha, hora y servicio; si falta alguno y no se deduce de la conversación, pregúntalo antes. Si el cliente no tiene ficha, usa cliente_nuevo (exige nombre, teléfono y correo).",
    campos: { cliente: texto("Referencia K de buscar_cliente"), cliente_nuevo: { type: "object", description: "Solo si no existe la ficha", properties: { nombre: texto("Nombre y apellido"), telefono: texto("Celular"), correo: texto("Correo") }, required: ["nombre", "telefono", "correo"], additionalProperties: false }, profesional: texto(PROF), fecha: FECHA("Día"), hora: HORA("Hora de inicio"), servicios: lista("Nombres de servicios tal como aparecen en SERVICIOS") }, obligatorios: ["profesional", "fecha", "hora", "servicios"] },
  { nombre: "mover_cita", tipo: "propone", roles: TODOS, descripcion: "Propone cambiar el día, la hora o el profesional de una cita. Solo manda lo que cambia.",
    campos: { cita: texto("Referencia C"), fecha: FECHA("Día nuevo"), hora: HORA("Hora nueva"), profesional: texto(PROF) }, obligatorios: ["cita"] },
  { nombre: "cancelar_cita", tipo: "propone", roles: TODOS, descripcion: "Propone cancelar una cita. Si no dijeron por qué, pregunta el motivo; no lo inventes.",
    campos: { cita: texto("Referencia C"), motivo: texto("cliente_aviso = el cliente avisó que no puede; profesional = el profesional no puede atender; error = mal agendada o duplicada; otro = cualquier otro (escribe la nota)", { enum: ["cliente_aviso", "profesional", "error", "otro"] }), nota: texto("Detalle del motivo; obligatorio con «otro»") }, obligatorios: ["cita", "motivo"] },
  { nombre: "marcar_no_llego", tipo: "propone", roles: TODOS, descripcion: "Propone marcar que el cliente no llegó. Solo si la hora de la cita ya empezó; si avisó antes que no viene, es cancelar_cita.",
    campos: { cita: texto("Referencia C") }, obligatorios: ["cita"] },
  { nombre: "bloquear_agenda", tipo: "propone", roles: TODOS, descripcion: "Propone cerrar la agenda: días completos, o un tramo de horas si das hora_inicio y hora_fin. No cancela las citas que ya existen.",
    campos: { profesionales: lista("Nombres de EQUIPO, «yo», o [\"todos\"]"), desde: FECHA("Primer día"), hasta: FECHA("Último día"), hora_inicio: HORA("Inicio del tramo"), hora_fin: HORA("Fin del tramo"), motivo: texto("Motivo corto") }, obligatorios: ["profesionales", "desde", "hasta"] },
  { nombre: "quitar_bloqueo", tipo: "propone", roles: TODOS, descripcion: "Propone quitar uno o más bloqueos vistos con ver_bloqueos.", campos: { bloqueos: lista("Referencias B") }, obligatorios: ["bloqueos"] },
  { nombre: "abrir_dia_extra", tipo: "propone", roles: TODOS, descripcion: "Propone que un profesional atienda una fecha puntual en que normalmente no trabaja, o con otro horario ese día.",
    campos: { profesionales: lista("Nombres de EQUIPO o «yo»"), fecha: FECHA("Día"), hora_inicio: HORA("Desde"), hora_fin: HORA("Hasta") }, obligatorios: ["profesionales", "fecha", "hora_inicio", "hora_fin"] },
  { nombre: "crear_nota", tipo: "propone", roles: ADMIN, descripcion: "Propone dejar una nota o recordatorio en el Dashboard de quien escribe.",
    campos: { texto: texto("La nota"), dia: { type: "integer", description: "Día del mes (1 a 31) si se repite cada mes" } }, obligatorios: ["texto"] },

  { nombre: "no_puedo", tipo: "cierra", roles: TODOS, descripcion: "Deja registrado que pidieron algo que ninguna herramienta permite hacer (cobrar, enviar mensajes, cambiar precios, borrar datos…), para que el equipo lo construya. Antes prueba buscar_ayuda. Después de usarla, dile a la persona con franqueza que eso todavía no lo haces tú y dónde se hace.",
    campos: { pedido: texto("Qué quería lograr, sin nombres de personas") }, obligatorios: ["pedido"] },
];

export const herramientasDe = (rol: RolOti) => HERRAMIENTAS.filter((h) => h.roles.includes(rol));
export const paraElModelo = (hs: Herramienta[]) => hs.map((h) => ({ name: h.nombre, description: h.descripcion, input_schema: { type: "object", properties: h.campos, required: h.obligatorios, additionalProperties: false } }));

/** Forma de los datos que mandó la IA (sin fiarse de ella). null = están bien. */
export function errorDeForma(h: Herramienta, e: any): string | null {
  if (!e || typeof e !== "object" || Array.isArray(e)) return "Faltan los datos.";
  for (const k of h.obligatorios) if (e[k] === undefined || e[k] === null || e[k] === "" || (Array.isArray(e[k]) && !e[k].length)) return `Falta «${k}».`;
  for (const [k, v] of Object.entries(e)) {
    const c = h.campos[k];
    if (!c) return `«${k}» no existe en esta herramienta.`;
    if (v === undefined || v === null || v === "") continue;
    if (c.type === "string" && (typeof v !== "string" || v.length > 300 || (c.enum && !c.enum.includes(v)))) return `«${k}» no es válido.`;
    if (c.type === "string" && /formato AAAA/.test(c.description) && !fechaReal(v as string)) return `«${k}» debe ser una fecha real AAAA-MM-DD.`;
    if (c.type === "string" && /formato HH:MM/.test(c.description) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v as string)) return `«${k}» debe ser una hora HH:MM.`;
    if (c.type === "integer" && !Number.isInteger(v)) return `«${k}» debe ser un número entero.`;
    if (c.type === "array" && (!Array.isArray(v) || v.length > 40 || v.some((x) => typeof x !== "string" || x.length > 120))) return `«${k}» debe ser una lista de textos.`;
    if (c.type === "object" && (typeof v !== "object" || Array.isArray(v) || Object.values(v as object).some((x) => typeof x !== "string" || x.length > 200))) return `«${k}» no es válido.`;
  }
  return null;
}
export const fechaReal = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(`${f}T12:00:00Z`)) && new Date(`${f}T12:00:00Z`).toISOString().slice(0, 10) === f;
