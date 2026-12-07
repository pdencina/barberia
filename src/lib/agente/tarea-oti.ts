// «Solucionar con asistente OTI»: arma la tarea de GitHub a partir de una falla del análisis. Lógica pura.
// Privacidad: la tarea nunca lleva teléfonos, correos ni enlaces con datos del cliente.
export function limpiarParaTarea(texto: unknown, max = 600): string {
  const t = typeof texto === "string" ? texto : "";
  return t
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠-⁯﻿]/g, " ")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[correo]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "[número]")
    .replace(/https?:\/\/\S+/g, "[enlace]")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

export interface TareaOti { titulo: string; cuerpo: string }
export function armarTareaOti(problema: unknown, solucion: unknown): TareaOti | null {
  const p = limpiarParaTarea(problema), s = limpiarParaTarea(solucion);
  if (p.length < 8) return null;
  const titulo = `OTI: ${p.slice(0, 80)}${p.length > 80 ? "…" : ""}`;
  const cuerpo = [
    "Tarea creada desde el panel (botón «Solucionar con asistente OTI»), a partir del análisis de conversaciones del agente de WhatsApp e Instagram.",
    "",
    `**Qué pasó:** ${p}`,
    s ? `**Qué corregir (sugerencia del análisis):** ${s}` : "",
    "",
    "**Instrucciones para quien la resuelva**",
    "- Lee `CLAUDE.md` y `AGENTS.md` del repositorio antes de empezar.",
    "- Busca la causa en el código del agente (`src/lib/agente/`, `src/app/api/agente/`). Cambios pequeños y acotados a esta falla.",
    "- No toques `.env*`, no pidas llaves y no hagas cambios destructivos en la base de datos. Las migraciones, si hacen falta, solo aditivas.",
    "- Antes de terminar: `npx tsc --noEmit` y `npx tsx scripts/test-agente-*.ts` deben pasar; agrega una prueba que cubra esta falla.",
    "- Abre un pull request hacia `main`. **No hagas merge**: lo revisa y aprueba una persona.",
    "- Si la falla no es un error de código (por ejemplo, falta un dato del negocio), no cambies código: comenta aquí qué hay que cargar en el panel.",
  ].filter((x) => x !== "" || true).join("\n");
  return { titulo, cuerpo };
}
