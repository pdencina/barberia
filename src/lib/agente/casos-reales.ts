// Convierte una falla real (pregunta + respuesta correcta que dio el dueño) en un caso de prueba SIN datos personales,
// y corre un conjunto de casos contra cualquier respondedor. Lógica pura, sin red ni base.
export interface CasoReal { pregunta: string; debeContener: string[]; origen: "aprender" | "derivada" | "manual" }

/** Quita teléfonos, correos, enlaces con usuario y números largos (RUT, cuentas). */
export function anonimizar(t: string): string {
  return t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo]").replace(/\+?\d[\d\s().-]{7,}\d/g, "[número]").replace(/@\w{3,}/g, "[usuario]").replace(/\s+/g, " ").trim();
}

/** Palabras con cifras/horas/enlaces de la respuesta correcta: lo que no puede faltar en una buena respuesta. */
export function claves(respuesta: string): string[] {
  const m = respuesta.match(/\$\s?[\d.]+|\d{1,2}:\d{2}|https?:\/\/\S+/g) ?? [];
  return Array.from(new Set(m.map((x) => x.replace(/[.,;)]+$/, "")))).slice(0, 4);
}

export function construirCaso(a: { pregunta: unknown; respuestaCorrecta: unknown; origen: CasoReal["origen"] }): CasoReal | null {
  if (typeof a.pregunta !== "string" || typeof a.respuestaCorrecta !== "string") return null;
  const pregunta = anonimizar(a.pregunta).slice(0, 300);
  if (pregunta.length < 6 || pregunta.includes("[número]") || pregunta.includes("[correo]")) return null; // preguntas con datos personales no se guardan
  const debeContener = claves(a.respuestaCorrecta);
  return debeContener.length ? { pregunta, debeContener, origen: a.origen } : null;
}

export async function correrCasos(casos: CasoReal[], responder: (pregunta: string) => Promise<string | null>): Promise<{ total: number; fallas: { pregunta: string; faltan: string[] }[] }> {
  const fallas: { pregunta: string; faltan: string[] }[] = [];
  for (const c of casos) {
    let r: string | null = null;
    try { r = await responder(c.pregunta); } catch { r = null; }
    const faltan = c.debeContener.filter((k) => !(r ?? "").includes(k));
    if (faltan.length) fallas.push({ pregunta: c.pregunta, faltan });
  }
  return { total: casos.length, fallas };
}
