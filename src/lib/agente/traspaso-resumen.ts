// Resumen de una línea para quien recibe la consulta (el dueño): qué quiere el cliente, qué dijo ya y qué falta pedirle.
// Se arma con reglas, sin IA y sin datos personales. Apagado por defecto: AGENTE_RESUMEN_TRASPASO=1.
import { intencionDeDerivacion, type IntencionDerivada } from "./derivacion";
import { normalizar } from "./faq-fija";

export const resumenTraspasoActivo = (env: Record<string, string | undefined> = process.env) => env.AGENTE_RESUMEN_TRASPASO === "1";

const DIA = /\b(hoy|manana|pasado manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/;
const HORA = /\b(?:a las|para las|las)\s+(\d{1,2})(?:[: ](\d{2}))?\b/;
const NOMBRE_INTENCION: Record<Exclude<IntencionDerivada, null>, string> = {
  cancelar: "quiere cancelar su hora", cambiar: "quiere cambiar su hora", hora: "pide una hora puntual", avisar_antes: "quiere que le avisen si se libera una hora",
};

export function resumenDeTraspaso(pregunta: unknown): string | null {
  if (typeof pregunta !== "string" || !pregunta.trim()) return null;
  const t = normalizar(pregunta).replace(/[!¡¿?.,;:*]+/g, " ");
  const intencion = intencionDeDerivacion(pregunta);
  const dia = DIA.exec(t)?.[1], h = HORA.exec(t);
  const dicho: string[] = [];
  if (dia) dicho.push(dia);
  if (h) dicho.push(`${h[1].padStart(2, "0")}:${h[2] ?? "00"}`);
  if (!intencion && !dicho.length) return null;
  const falta: string[] = [];
  if (intencion) { if (!dia) falta.push("día"); if (!h) falta.push("hora"); falta.push("nombre", "profesional"); }
  const partes = [intencion ? `Cliente ${NOMBRE_INTENCION[intencion]}` : "Cliente consulta"];
  if (dicho.length) partes.push(`ya dijo: ${dicho.join(" ")}`);
  if (falta.length) partes.push(`falta pedirle: ${falta.join(", ")}`);
  return partes.join(" · ");
}
