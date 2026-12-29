// "07:00 (AM)" / "19:30 (PM)": en todo mensaje al cliente la hora va marcada, para que nadie confunda la mañana con la tarde.
export function horaAmPm(hhmm: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? "").trim());
  if (!m || Number(m[1]) > 23) return String(hhmm ?? "");
  return `${m[1].padStart(2, "0")}:${m[2]} (${Number(m[1]) < 12 ? "AM" : "PM"})`;
}

const HORA_SUELTA = /(?<![\w:/.=-])([01]\d|2[0-3]):([0-5]\d)(?![\d:])(?![*_]*\s*(?:\(?\s*[ap]\.?\s?m\b|de la (?:mañana|tarde|noche|madrugada)))(?:\s*(?:hrs?|horas)\b\.?)?/gi;
/** Marca AM o PM en todas las horas de un mensaje de chat, sin paréntesis para que se lea limpio ("19:00" y "19:00 (PM)" → "19:00 PM"). Se aplica justo antes de enviar. */
export function conAmPm(texto: string): string {
  return texto.replace(/(?<=[01]\d:[0-5]\d|2[0-3]:[0-5]\d) ?- ?(?=(?:[01]\d|2[0-3]):[0-5]\d)/g, " a ").replace(HORA_SUELTA, (_t, h, m) => horaAmPm(`${h}:${m}`)).replace(/(\d{2}:\d{2}) \((AM|PM)\)/g, "$1 $2");
}
