// ¿Quién contesta: las reglas de siempre (rápidas y gratis) o la IA? Solo se usa cuando el negocio tiene encendido «Oti inteligente». Pura.
import { norm } from "../texto";
import { pideHoras } from "../bloqueo";

/** «¿Cómo cancelo una cita?», «¿dónde veo…?»: quiere aprender a hacerlo, no que se haga. */
export const esPreguntaDeUso = (texto: string) => /^(?:hola |oye |oti |y )*(?:como (?!esta|estan|va|van|andan|viene)|donde (?:esta |estan )?(?:el |la |los |las )?(?:boton|menu|pantalla|se|puedo|veo|cambio|configuro|encuentro|agrego|edito)|que es |que son |para que sirve|que significa|en que pantalla)/.test(norm(texto));

const AGENDA_COSA = /\b(mi|la|su|tu|las|una|esa|esta|de) agendas?\b/g; // «cierra mi agenda» no es «agenda a Juan»
const VERBO_CITA = /\b(agend\w+|reagend\w+|reserv(?:a|ar|ale|ame|arle|emos)|cancel\w+|anul\w+|muev\w+|mover\w*|reprogram\w+|adelant\w+|atras(?:a|ar|ale)|no (?:vino|viene|llego|se presento))\b/;
const COSA_CITA = /\b(citas?|hora a|la hora de|las horas de|proxim[oa] (?:cita|cliente)|quien (?:sigue|viene|tengo|tiene)|a quien (?:tengo|atiendo)|huecos?|hora libre|horas libres|tienes hora|hay hora|hay cupo)\b/;
const PLURAL_BLOQUEOS = /\b(?:todos|mis) (?:los |mis )?bloqueos\b/;
const DIA_EXTRA = /\b(?:dia|horario|hora|jornada|turno) (?:de )?(?:extra|especial)\b/;

/** Pedidos que las reglas entienden mal o contestan con «hazlo tú»: van directo a la IA. */
export function primeroIA(texto: string): boolean {
  if (esPreguntaDeUso(texto)) return false;
  const t = norm(texto).replace(AGENDA_COSA, " ");
  if (/\b(bloque\w*|cierr\w*|cerrar|desbloque\w*|liber\w+)\b/.test(t)) return !PLURAL_BLOQUEOS.test(t) && (pideHoras(texto) || /\b(ese|el|un) bloqueo\b/.test(t));
  if (/\b(?:gaste|pague|compre|recibi|recuerdame|anota|nota)\b/.test(t)) return false;
  if (DIA_EXTRA.test(t)) return false;
  return VERBO_CITA.test(t) || COSA_CITA.test(t);
}

/** Respuesta a una propuesta en pantalla. Solo frases inequívocas; cualquier otra cosa se conversa. Lo delicado exige «confirmo». */
export function respuestaSiNo(texto: string, riesgo: "normal" | "alto"): "si" | "no" | "falta_confirmo" | null {
  const t = norm(texto);
  if (/^(?:no|nop|no gracias|mejor no|dejalo|dejalo asi|no lo hagas|olvidalo|cancelalo|ya no)$/.test(t)) return "no";
  if (/^(?:si )?(?:confirmo|confirmado|lo confirmo)$/.test(t)) return "si";
  if (/^(?:si|sii+|sip|dale|si dale|ok|oka|okey|ya|ya dale|bueno|listo|perfecto|correcto|de acuerdo|si por favor|si porfa|por favor|hazlo|si hazlo|dale nomas|claro|si claro|obvio|eso)$/.test(t)) return riesgo === "alto" ? "falta_confirmo" : "si";
  return null;
}
