// Correos mal escritos ("maria@gmailcom", "juan@hotmail", "pedro@gmail..com"): se detectan y se le pide corregirlos,
// en vez de seguir como si nada o pasarle la consulta al equipo.
const VALIDO = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const DOMINIOS = ["gmail", "hotmail", "outlook", "yahoo", "icloud", "live", "protonmail"];

/** El primer "algo@algo" del mensaje que NO es un correo válido, o null. */
export function correoMalEscrito(texto: string): { escrito: string; sugerido: string | null } | null {
  for (const bruto of texto.split(/\s+/)) {
    const t = bruto.replace(/^[^A-Za-z0-9]+|[,;:!?)\]]+$/g, "").replace(/\.+$/, "");
    if (!t.includes("@") || VALIDO.test(t)) continue;
    if (!/^[^@]+@[^@]+$/.test(t) && !/^[^@]+@$/.test(t)) continue;
    const [local, dominio = ""] = t.split("@");
    if (!local) continue;
    const d = dominio.toLowerCase().replace(/\.{2,}/g, ".");
    let sugerido: string | null = null;
    for (const base of DOMINIOS) {
      if (d === base || d === `${base}com` || d === `${base}.co` || d === `${base}cl`) { sugerido = `${local}@${base}.${d.endsWith("cl") ? "cl" : "com"}`; break; }
    }
    if (!sugerido && /[^.]com$/.test(d)) sugerido = `${local}@${d.replace(/com$/, ".com")}`;
    if (!sugerido && /\.\./.test(dominio)) sugerido = `${local}@${d}`;
    return { escrito: t, sugerido };
  }
  return null;
}

export function textoCorreoInvalido(c: { escrito: string; sugerido: string | null }): string {
  return c.sugerido
    ? `El correo *${c.escrito}* parece tener un error. ¿Quisiste escribir *${c.sugerido}*? Respóndeme con el correo correcto, por favor.`
    : `El correo *${c.escrito}* parece tener un error (revisa el @ y el punto antes de "com" o "cl"). ¿Me lo escribes de nuevo?`;
}
