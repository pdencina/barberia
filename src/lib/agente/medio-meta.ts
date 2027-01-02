// Descarga de fotos y documentos que manda el cliente por WhatsApp. Puro, sin red.

/** Meta entrega los adjuntos desde lookaside.fbsbx.com (y a veces fbcdn/whatsapp). Solo ahí se manda el token. */
export function urlDeMetaPermitida(url: unknown): url is string {
  if (typeof url !== "string") return false;
  return /^https:\/\/(?:[a-z0-9-]+\.)*(?:fbsbx\.com|fbcdn\.net|facebook\.com|whatsapp\.net)\//i.test(url);
}
