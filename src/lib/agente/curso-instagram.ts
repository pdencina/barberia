// Modo curso en Instagram: mismas reglas que WhatsApp, solo texto y con enlaces en vez de archivos. La IA se inyecta.
import { esAfirmativoSuelto, esCierreConversacion, opcionMenu, pideHumano, pideInfoCursoGeneral, textoDeCierre, textoResumenCurso } from "./menu";
import { quiereInscribirse, TEXTO_CURSO_SI } from "./curso";
import { conDatosBancarios, pideDatosTransferencia, textoTransferencia } from "./transferencia";
import { directaDelCurso, respuestaDelCurso, pideTodoElCurso, MALLA_CURSO, PAGINA_CURSO, TEXTO_CURSO_QUE_SABER } from "./curso-datos";
import { TEXTO_SIN_RESPUESTA_INSTAGRAM } from "./instagram";
import { momentoDelCurso, TEXTO_CURSO_CARO, TEXTO_CURSO_PAGO, TEXTO_CURSO_PENSAR, TEXTO_CURSO_QUIERE_IG } from "./curso-cierre";

export const TEXTO_CURSO_AVISO = TEXTO_SIN_RESPUESTA_INSTAGRAM;
export const resumenCursoInstagram = () => textoResumenCurso().replace(/📄[^\n]*/, `📄 *MALLA:*\n${MALLA_CURSO}`);

/** `avisar` = además lo ve el dueño (quiere inscribirse, pide una persona, o nadie supo el dato). */
export async function responderCursoInstagram(texto: string, ia: (t: string) => Promise<string | null>, banco: string | null = null): Promise<{ texto: string; avisar: boolean }> {
  if (pideHumano(texto)) return { texto: TEXTO_CURSO_AVISO, avisar: true };
  const momento = momentoDelCurso(texto);
  if (momento === "pago") return { texto: TEXTO_CURSO_PAGO, avisar: true };
  if (momento === "quiere") return { texto: TEXTO_CURSO_QUIERE_IG(PAGINA_CURSO), avisar: true };
  if (momento === "caro") return { texto: `${TEXTO_CURSO_CARO}\n\nPara reservar tu cupo: ${PAGINA_CURSO}`, avisar: false };
  if (momento === "pensar") return { texto: `${TEXTO_CURSO_PENSAR.replace("aquí mismo", "aquí")}\n${PAGINA_CURSO}`, avisar: false };
  if (banco && pideDatosTransferencia(texto, true)) return { texto: textoTransferencia(banco, true), avisar: quiereInscribirse(texto) };
  if (opcionMenu(texto) === 2 || pideTodoElCurso(texto) || pideInfoCursoGeneral(texto)) return { texto: resumenCursoInstagram(), avisar: false };
  if (!/[a-záéíóúüñ0-9]/i.test(texto)) return { texto: TEXTO_CURSO_QUE_SABER, avisar: false };
  if (esCierreConversacion(texto)) return { texto: textoDeCierre(texto), avisar: false };
  if (esAfirmativoSuelto(texto)) return { texto: TEXTO_CURSO_SI, avisar: false };
  const inscribe = quiereInscribirse(texto), directa = directaDelCurso(texto, "instagram");
  if (directa) return { texto: conDatosBancarios(directa, banco), avisar: inscribe };
  let r: string | null = null;
  try { r = await ia(texto); } catch { r = null; }
  r ??= respuestaDelCurso(texto, "instagram");
  if (r) return { texto: conDatosBancarios(r, banco), avisar: inscribe };
  return { texto: `Ese detalle te lo confirma una persona del equipo por aquí 🙌\nMientras tanto, aquí está toda la información del curso:\n${PAGINA_CURSO}`, avisar: true };
}
