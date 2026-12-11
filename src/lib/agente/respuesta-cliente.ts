export type RespuestaCliente = "confirmar" | "cancelar" | "modificar" | "no_quiero_mensajes" | "desconocido";

// HECHO del contrato local: no devuelve texto ni contexto de identidad/cita.
// Solo clasifica; nunca autoriza, escribe, registra ni envía. No se conecta a rutas.
// INFERENCIA de diseño conservador: lista cerrada de frases completas; todo lo demás se abstiene.
// "sí", "ok", emojis y preguntas sin contexto no son confirmación ni cancelación inequívocas.
const CONFIRMAR = new Set([
  "confirmo", "confirmar", "confirmo mi cita", "confirmo la cita", "confirmo asistencia",
  // Respuestas escritas a mano a la confirmación (solo valen si el cliente recibió una confirmación reciente; si no, el mensaje sigue el camino normal).
  "hora confirmada", "cita confirmada", "confirmada", "confirmado", "ok confirmo", "ok confirmado", "confirmo gracias", "listo confirmo", "gracias confirmo",
  "si voy", "si asistire", "asistire", "ahi estare", "estare ahi", "ahi nos vemos", "si asistiremos", "confirmamos", "ok gracias", "listo gracias", "ok perfecto", "perfecto gracias",
  "confirmo mi asistencia", "quiero confirmar mi cita", "si confirmo", "si confirmo mi cita",
]);
const CANCELAR = new Set([
  "cancelo", "cancelar", "cancelo mi cita", "cancelo la cita", "quiero cancelar mi cita",
  "quiero cancelar la cita", "necesito cancelar mi cita", "deseo cancelar mi cita",
]);
const MODIFICAR = new Set([
  "modificar mi cita", "modificar la cita", "modificar cita", "quiero modificar mi cita", "necesito modificar mi cita",
  "cambiar mi cita", "quiero cambiar mi cita", "necesito cambiar mi cita", "reprogramar mi cita", "quiero reprogramar mi cita",
]);
const BAJA = new Set([
  "baja", "stop", "darme de baja", "quiero darme de baja", "no quiero mensajes",
  "no quiero mas mensajes", "no quiero recibir mensajes", "no quiero recibir mas mensajes",
  "no deseo recibir mensajes", "no deseo recibir mas mensajes", "no me contacten",
  "no me escriban", "dejen de escribirme", "dejen de enviarme mensajes",
  "no me manden mas mensajes", "no enviar mas mensajes", "dejar de recibir mensajes",
]);

const SI_INICIO = "(?:si+|sip|sipo|ok|okey|okay|yes|yeah|yep|yup|sure|confirmed|oka|dale|ya|claro|obvio|listo|perfecto|confirmo|confirmado|confirmada|voy|asisto|asistire|asistiremos|por supuesto|ahi estare|alla estare|alli estare|nos vemos|de una|sin falta|confirmadisimo|confirmadisima)";
const SI_RESTO = "(?:si+|po|voy|vamos|ire|confirmo|confirmado|confirmada|confirmamos|asisto|asistire|asistiremos|gracias|muchas|porfa|por favor|a ir|claro|ahi estare|alla estare|estare|bro|hermano|compa|de todas maneras|todo bien|pa|pal|para|el|la|mi|al|corte|hora|cita|nos|vemos|manana|hoy|de|una|sin|falta|ahi|alla|entonces|listo|perfecto|ok|dale|estamos|seguro)";
const SI = new RegExp(`^${SI_INICIO}(?: ${SI_RESTO})*$`);
const SOLO_OK = new RegExp("^\\s*(?:(?:👍|👌|✅)[\\u{1F3FB}-\\u{1F3FF}\\uFE0F]?\\s*)+$", "u");
const ADORNOS = new RegExp("(?:[.,!¡:;()*]|\\p{Extended_Pictographic}|[\\u{1F3FB}-\\u{1F3FF}\\uFE0F])", "gu");
/** Un "sí" corto ("Si", "sí voy", "dale gracias", 👍). SOLO vale como confirmación si lo último que se le envió fue la confirmación de su hora. */
export function esSiDeConfirmacion(texto: unknown): boolean {
  if (typeof texto !== "string" || texto.length > 80) return false;
  if (SOLO_OK.test(texto)) return true;
  if (texto.includes("?") || texto.includes("¿")) return false;
  // Signos y caritas se ignoran; cualquier otra cosa (dígitos, "no", otro alfabeto) deja de ser un "sí".
  const t = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(ADORNOS, " ").replace(/\s+/g, " ").trim();
  return SI.test(t) || LLEGA.test(t);
}
// «Nos vemos a la tarde», «por allá estaré», «ahí estaré a la noche»: avisan que van a ir, sin dar otra hora (con dígitos no vale: puede ser un cambio de hora).
const LLEGA = /^(?:(?:ok|dale|listo|si|perfecto|ya) )?(?:(?:nos vemos|ahi nos vemos|alla nos vemos)|(?:(?:por )?(?:alla|ahi|aca) estare))(?: (?:alla|ahi|entonces|po|nos vemos))*(?: (?:a la|en la|mas|al|en un|hoy|manana)(?: (?:tarde|noche|temprano|rato))?)?(?: (?:gracias|nos vemos|po))*$/;

export function clasificarRespuestaCliente(texto: unknown): RespuestaCliente {
  // No convertir objetos a string: podría ejecutar código externo o reflejar datos privados.
  if (typeof texto !== "string" || texto.length === 0 || texto.length > 160) return "desconocido";
  // Caracteres invisibles de formato (p.ej. bidi/zero-width) no se eliminan para aceptar órdenes ocultas.
  if (/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(texto)) return "desconocido";
  // La ñ es otra letra, no una n con acento: "coñfirmo" no es "confirmo". Se compone a NFC (n + tilde suelta = ñ) y se rechaza.
  const compuesto = texto.normalize("NFC");
  if (/[ñÑ]/.test(compuesto)) return "desconocido";
  const normalizado = compuesto
    .normalize("NFD")
    // También preservar ñ si otra marca impide componer n+tilde directamente en NFC.
    .replace(/n(?=[\u0300-\u036f]*\u0303)/gi, "ñ")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(?:\.|!+)$/, "")
    .trim();

  // No usar búsqueda parcial: "no confirmo", "confirmo pero..." y texto adicional quedan fuera.
  // Dígitos, emojis, signos de pregunta, citas y alfabetos ajenos no forman parte del contrato.
  if (!/^[a-z]+(?: [a-z]+)*$/.test(normalizado)) return "desconocido";
  if (BAJA.has(normalizado)) return "no_quiero_mensajes";
  if (CONFIRMAR.has(normalizado)) return "confirmar";
  if (CANCELAR.has(normalizado)) return "cancelar";
  if (MODIFICAR.has(normalizado)) return "modificar";
  return "desconocido";
}
