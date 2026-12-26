// Celular guardado como sea -> número para wa.me (con código de país). Puro, se prueba con scripts/test-telefono-wa.ts.
export type NumeroWa = { ok: true; numero: string; aviso: string } | { ok: false; aviso: string };

export function numeroWhatsApp(raw: string | null | undefined): NumeroWa {
  const texto = String(raw || "").trim();
  let d = texto.replace(/\D/g, "").replace(/^0+/, "");
  const incompleto: NumeroWa = { ok: false, aviso: `El número ${texto || "de esta ficha"} está incompleto o mal escrito. Corrígelo en la ficha (un celular se escribe +56 9 1234 5678).` };
  // Con «+» u «00» es un número internacional escrito completo: se respeta.
  if (/^(\+|00)/.test(texto) && !d.startsWith("56")) return d.length >= 8 && d.length <= 15 ? { ok: true, numero: d, aviso: "" } : incompleto;
  if (d.startsWith("56") && d.length >= 11) return d.length === 11 ? { ok: true, numero: d, aviso: "" } : incompleto;
  if (d.length === 9) return { ok: true, numero: `56${d}`, aviso: "" };
  if (d.length === 8) return { ok: true, numero: `569${d}`, aviso: `El número guardado (${texto}) tiene 8 dígitos; abrí WhatsApp agregando +56 9. Confirma que sea la persona y corrige la ficha.` };
  if (d.length >= 10 && d.length <= 15 && !d.startsWith("56")) return { ok: true, numero: d, aviso: "" };
  return incompleto;
}
