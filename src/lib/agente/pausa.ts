// Pausa del agente en UN chat: se guarda como una marca en el mismo historial de conversaciones (sin tabla nueva).
// El estado de un contacto es la última marca que tenga ("[pausa]" o "[reanuda]").
export const MARCA_PAUSA = "[pausa]";
export const MARCA_REANUDA = "[reanuda]";
export const esMarcaPausa = (t: string) => t === MARCA_PAUSA || t === MARCA_REANUDA;
export const TEXTO_COMPROBANTE = "Muchas gracias, recibimos la imagen. Un agente está recepcionando y validando esta conversación.\n\nMuchas gracias por escribirnos, con gusto te podemos ayudar.";
/** Mensajes ordenados del más nuevo al más viejo. */
export const estaPausado = (mensajes: { texto: string }[]) => { for (const m of mensajes) { if (m.texto === MARCA_PAUSA) return true; if (m.texto === MARCA_REANUDA) return false; } return false; };
/** Imagen o documento guardado como "[imagen:ID]". */
export const medioDeTexto = (t: string): { tipo: "imagen" | "documento"; id: string } | null => { const m = /^\[(imagen|documento):(\d{5,40})\]$/.exec(t); return m ? { tipo: m[1] as "imagen" | "documento", id: m[2] } : null; };
