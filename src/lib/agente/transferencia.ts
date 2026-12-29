// "¿Cuáles son los datos para transferir?": se entregan en el chat, sin mandar a nadie a una página.
// Los datos salen de la respuesta del abono que el negocio ya tiene en sus preguntas (Mejorar el agente): se cambian en un solo lugar y nunca se mezclan entre negocios.
import { normalizar, type DatosFaq } from "./faq-fija";

const limpio = (t: string) => normalizar(t).replace(/ñ/g, "n").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const TRANSFERIR = "(?:tr?an?s?fer\\w*|deposit\\w*|abonar|abono)";
const PIDE = [
  new RegExp(`\\b(?:datos?|informacion|info) (?:\\w+ ){0,4}?(?:${TRANSFERIR}|bancari\\w*|banco|cuenta|pago|pagar)\\b`),
  new RegExp(`\\b(?:donde|a donde|adonde|como|(?:a )?(?:que|k|q|cual) (?:cuenta|banco)) (?:\\w+ ){0,3}?(?:transfiero|deposito|abono|${TRANSFERIR})\\b`),
  /\b(?:numero|n|nro|num) (?:de )?(?:la |su |tu )?cuenta\b/, /\bcuenta (?:bancaria|vista|corriente|rut|para|donde)\b/, /\b(?:que|k|q|cual es (?:la|su|tu)|(?:dame|deme|envia\w*|manda\w*|pasa\w*|tiene\w*) (?:la|su|tu|una)) cuenta\b/,
  /\b(?:rut|datos?) (?:de |del |para )(?:la |el )?(?:empresa|barberia|cuenta|transf\w*)\b/,
  /\b(?:quiero|kiero|quisiera|puedo|prefiero|voy a|me gustaria) (?:\w+ ){0,2}?(?:transferir|transferirle\w*|depositar)\b/,
  /^(?:(?:hola|ok|ya|si|por|con) )*(?:transferir|transferencia|deposito|datos)(?: (?:por favor|porfa|porfavor))?$/,
];
/** Ya pagó, se equivocó o quiere su plata de vuelta: eso lo ve una persona. */
const OTRA_COSA = /\b(?:transferi|transferido|deposite|depositado|abone|abonado|pague|pagado|comprobante|devol\w*|devuel\w*|reembols\w*|error|equivo\w*|no me (?:deja|funciona|llego)|modificar|cambiar|actualizar|mis datos)\b/;

/** `palabraSuelta`: "transferencia" o "datos" a secas solo significan esto hablando del curso. */
export function pideDatosTransferencia(texto: string, palabraSuelta = false): boolean {
  const t = limpio(texto);
  // "Info, precio, formas de pago y malla" pide información: antes recibía los datos del banco.
  if (!t || t.split(" ").length > 30 || OTRA_COSA.test(t) || (/\b(?:formas?|medios?|metodos?|modos?) de pago\b/.test(t) && !new RegExp(`\\b(?:${TRANSFERIR}|cuenta|banco|rut)\\b`).test(t))) return false;
  return PIDE.slice(0, palabraSuelta ? undefined : -1).some((r) => r.test(t));
}

/** Las líneas de la cuenta, tal como las tiene el negocio. null = no las ha cargado. */
export function datosBancarios(datos: Pick<DatosFaq, "personalizadas"> | null | undefined): string | null {
  for (const p of datos?.personalizadas ?? []) {
    const lineas = String(p?.respuesta ?? "").split("\n").map((l) => l.trim()).filter((l) => /^[•*-]\s/.test(l)).map((l) => l.replace(/^[•*-]\s+/, ""));
    if (lineas.some((l) => /^RUT\b/i.test(l)) && lineas.some((l) => /cuenta\s*:\s*[\d-]{5,}/i.test(l))) return lineas.map((l) => `• ${l.includes(":") ? l : `Nombre: ${l}`}`).join("\n");
  }
  return null;
}
const ENVIA = "Cuando transfieras, envía el comprobante por este chat";
export const esTextoTransferencia = (t: string) => t.includes(ENVIA) && /\bRUT\b/.test(t);

export function textoTransferencia(banco: string, delCurso: boolean): string {
  return delCurso
    ? `🏦 *Datos para transferir el abono del curso* (*$100.000*):\n\n${banco}\n\n${ENVIA} con tu nombre completo y dejamos reservado tu cupo 🙌`
    : `🏦 *Datos para transferir:*\n\n${banco}\n\n${ENVIA} y cuéntanos para qué es el pago 🙌`;
}

/** Una respuesta que manda a la página a buscar los datos (la fija o la de la IA) sale con los datos incluidos. */
export function conDatosBancarios(respuesta: string, banco: string | null): string {
  if (!banco || /\bRUT\b/.test(respuesta) || !/transfiere el abono|datos (?:para|de) (?:la )?transf/i.test(respuesta)) return respuesta;
  const sin = respuesta.split("\n").filter((l) => !/^Si prefieres transferir, en la misma página/.test(l)).join("\n").trim();
  return `${sin}\n\n🏦 *Si prefieres transferir el abono:*\n${banco}\n\n${ENVIA} con tu nombre completo.`;
}
