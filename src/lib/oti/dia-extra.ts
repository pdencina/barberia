import { norm } from "./texto";
import { fechas, type MiembroEquipo } from "./bloqueo";

// Entiende «abre el domingo 6», «necesito agendar este domingo», «hora extra el sabado de 10 a 14 para Camila».
// Regla simple, sin IA. Lo que falte (profesional, fecha u horas) se completa en la misma tarjeta: no se hace dar vueltas a nadie.
export interface PedidoDiaExtra {
  fecha: string | null;
  profesionales: string[]; // ids reconocidos (vacio = se eligen en la tarjeta)
  desde: string | null;
  hasta: string | null;
  fuerte: boolean; // true = pide abrir un dia/horario extra; false = quiere agendar en un dia que quizas esta cerrado
}

const DIA = "domingo|lunes|martes|miercoles|jueves|viernes|sabado|feriado";
const OTRO_TEMA = /\b(caja|link|enlace|pantalla|sesion|cuenta|pestana|vacaciones|ventas?|vendi\w*|cuanto|boleta|factura|gast\w+|pague)\b/;
const CERRAR = /\b(cierr\w*|cerrar|bloque\w*|desbloque\w*)\b/;
const NEGADO = /\bno (?:voy a |podre |puedo )?(?:atiend\w*|atender|trabaj\w*|abr\w+|estare)\b/;
const EXTRA = new RegExp(`\\b(?:horario|hora|horas|dia|jornada|turno|atencion) (?:de )?(?:extra\\w*|especial\\w*)\\b|\\bextra horario\\b|\\b(?:${DIA}) extra\\b`);
const ABRIR = /\b(abr(?:e|ir|eme|an|o|amos|imos|iremos|ira|iran)|habilit\w+|activ(?:a|ar|ame)|apertur\w+)\b/;
const AGENDAR = /\b(agend\w+|reserv\w+|atend\w+|atiend\w+|trabaj\w+|(?:dar|tomar|anotar|poner) (?:una )?horas?)\b/;
const SENAL_CERRADO = /\b(domingo|feriado|dia libre|no me deja|no deja|no puedo|no aparece|no sale|cerrado)\b/;

const hora = (h: string, m?: string) => { const n = Number(h), mm = Number(m || 0); return n <= 23 && mm <= 59 ? `${String(n).padStart(2, "0")}:${String(mm).padStart(2, "0")}` : null; };

export function entenderHoras(texto: string): { desde: string | null; hasta: string | null } {
  // Aqui se conservan «:» y «.» (11:30), que norm() borra.
  const t = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
  const r = t.match(/\b(?:de|desde)(?: las?)? (\d{1,2})(?:[:.h](\d{2}))?(?: ?(?:hrs?|am|pm))? (?:a|hasta)(?: las?)? (\d{1,2})(?:[:.h](\d{2}))?( ?pm| de la tarde)?\b/)
    || t.match(/\b(\d{1,2})[:.](\d{2}) ?(?:a|-|hasta)(?: las)? ?(\d{1,2})(?:[:.](\d{2}))?()/);
  if (r) {
    let a = Number(r[1]), b = Number(r[3]);
    if ((b <= a || r[5]) && b < 12) b += 12;
    if (a < 7) a += 12; // «de 3 a 6» es en la tarde
    if (b <= a && b < 12) b += 12;
    const desde = hora(String(a), r[2]), hasta = hora(String(b), r[4]);
    return desde && hasta && hasta > desde ? { desde, hasta } : { desde: null, hasta: null };
  }
  const u = t.match(/\ba las (\d{1,2})(?:[:.h](\d{2}))?\b/);
  if (u) { const n = Number(u[1]); return { desde: hora(String(n < 7 ? n + 12 : n), u[2]), hasta: null }; }
  return { desde: null, hasta: null };
}

export function entenderDiaExtra(texto: string, hoy: string, equipo: MiembroEquipo[], yoId?: string | null): PedidoDiaExtra | null {
  const t = norm(texto);
  if (OTRO_TEMA.test(t) || CERRAR.test(t) || (NEGADO.test(t) && !/\bpero\b/.test(t))) return null;
  const fs = fechas(t, hoy);
  const nombraDia = new RegExp(`\\b(?:${DIA})\\b`).test(t) || fs.length > 0;
  const fuerte = EXTRA.test(t) || (ABRIR.test(t) && (nombraDia || /\bagenda\b/.test(t)));
  const debil = !fuerte && nombraDia && AGENDAR.test(t) && SENAL_CERRADO.test(t);
  if (!fuerte && !debil) return null;

  let ids: string[] = [];
  if (/\b(todos|todo el equipo|todas)\b/.test(t)) ids = equipo.map((m) => m.id);
  else {
    ids = equipo.filter((m) => {
      const n = norm(m.name), p = n.split(" ")[0];
      return !!n && (` ${t} `.includes(` ${n} `) || (p.length >= 3 && new RegExp(`\\b${p}\\b`).test(t)));
    }).map((m) => m.id);
    if (ids.length > 1) ids = ids.filter((id) => ` ${t} `.includes(` ${norm(equipo.find((m) => m.id === id)!.name)} `)); // nombre repetido: se elige en la tarjeta
    if (!ids.length && yoId && /\b(mi agenda|mi horario|yo)\b/.test(t) && equipo.some((m) => m.id === yoId)) ids = [yoId];
  }
  const f = fs.find((x) => x.iso >= hoy)?.iso ?? null;
  return { fecha: f, profesionales: ids, ...entenderHoras(texto), fuerte };
}
