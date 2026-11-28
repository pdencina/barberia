"use client";

import { useState } from "react";
import { Sparkles, GraduationCap } from "lucide-react";
import { Panel } from "@/components/ui/premium";

interface Analisis { resumen: string; bien: string[]; fallas: { contacto: string | null; problema: string; solucion: string }[]; pendientes: { contacto: string | null; falta: string }[]; revisadas: number; total: number }
interface Pregunta { tema: string; ejemplo: string; pregunta: string; propuesta: string; claves: string[] }
interface Fila extends Pregunta { respuesta: string; frases: string; estado: "" | "guardando" | "guardada" | "omitida"; error: string }

const llamar = async (cuerpo: unknown) => {
  const r = await fetch("/api/agente/chats/aprender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "No se pudo completar");
  return j;
};
const boton = "inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50";

export function AprenderPanel({ nombre, onVer }: { nombre: (contacto: string) => string | null; onVer: (contacto: string) => void }) {
  const [ocupado, setOcupado] = useState<"" | "analizar" | "preguntas">("");
  const [error, setError] = useState("");
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [filas, setFilas] = useState<Fila[] | null>(null);

  async function pedir(accion: "analizar" | "preguntas") {
    setOcupado(accion); setError("");
    try {
      const j = await llamar({ accion });
      if (accion === "analizar") { setAnalisis(j); setFilas(null); }
      else { setFilas((j.preguntas as Pregunta[]).map((p) => ({ ...p, respuesta: p.propuesta, frases: p.claves.join(", "), estado: "", error: "" }))); setAnalisis(null); }
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar"); }
    setOcupado("");
  }
  const cambiar = (i: number, c: Partial<Fila>) => setFilas((f) => f && f.map((x, j) => (j === i ? { ...x, ...c } : x)));
  async function guardar(i: number) {
    const f = filas?.[i]; if (!f) return;
    cambiar(i, { estado: "guardando", error: "" });
    try { await llamar({ accion: "guardar", tema: f.tema, respuesta: f.respuesta, claves: f.frases.split(",") }); cambiar(i, { estado: "guardada" }); }
    catch (e) { cambiar(i, { estado: "", error: e instanceof Error ? e.message : "No se pudo guardar" }); }
  }
  const ver = (contacto: string | null) => contacto && <button onClick={() => onVer(contacto)} className="ml-1 text-xs font-semibold text-brand-blue underline">{nombre(contacto) ?? "Ver chat"}</button>;

  return (
    <Panel title="Mejorar el agente" subtitle="La IA revisa las conversaciones. No le escribe a ningún cliente.">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => pedir("analizar")} disabled={!!ocupado} className={boton}><Sparkles className="h-4 w-4" />{ocupado === "analizar" ? "Analizando… (puede tardar un minuto)" : "Analizar todas las respuestas de hoy"}</button>
        <button onClick={() => pedir("preguntas")} disabled={!!ocupado} className={boton}><GraduationCap className="h-4 w-4" />{ocupado === "preguntas" ? "Preparando preguntas…" : "Aprender de las respuestas"}</button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {analisis && (
        <div className="mt-3 space-y-3 text-sm text-brand-dark">
          <p>{analisis.resumen}</p>
          <p className="text-xs text-brand-gray">Revisadas {analisis.revisadas} de {analisis.total} conversaciones de hoy.</p>
          {analisis.fallas.length > 0 && <div><p className="font-semibold text-red-700">Para corregir</p><ul className="list-disc space-y-1 pl-5">{analisis.fallas.map((f, i) => <li key={i}>{f.problema}{f.solucion && <span className="text-brand-gray"> → {f.solucion}</span>}{ver(f.contacto)}</li>)}</ul></div>}
          {analisis.pendientes.length > 0 && <div><p className="font-semibold text-amber-700">Siguen esperando</p><ul className="list-disc space-y-1 pl-5">{analisis.pendientes.map((f, i) => <li key={i}>{f.falta}{ver(f.contacto)}</li>)}</ul></div>}
          {analisis.bien.length > 0 && <div><p className="font-semibold text-emerald-700">Funcionó bien</p><ul className="list-disc pl-5">{analisis.bien.map((b, i) => <li key={i}>{b}</li>)}</ul></div>}
          <button onClick={() => setAnalisis(null)} className="text-xs text-brand-gray underline">Cerrar análisis</button>
        </div>
      )}

      {filas && (
        <div className="mt-3 space-y-3">
          {filas.length === 0 && <p className="text-sm text-brand-gray">No encontré dudas nuevas en los últimos 3 días.</p>}
          {filas.map((f, i) => f.estado === "omitida" ? null : (
            <div key={i} className="rounded-xl border border-gray-200 p-3 text-sm">
              <p className="font-semibold text-brand-dark">{f.pregunta}</p>
              {f.ejemplo && <p className="mt-0.5 text-xs text-brand-gray">Un cliente escribió: «{f.ejemplo}»</p>}
              {f.estado === "guardada" ? <p role="status" className="mt-2 text-emerald-700">Guardada. El agente la usará cuando le escriban algo así.</p> : (
                <>
                  <label className="mt-2 block text-xs font-semibold text-brand-gray">Qué debe responder el agente
                    <textarea value={f.respuesta} onChange={(e) => cambiar(i, { respuesta: e.target.value })} maxLength={700} rows={3} placeholder="Escríbelo tal como se lo dirías al cliente" className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal text-brand-dark" />
                  </label>
                  <label className="mt-2 block text-xs font-semibold text-brand-gray">Cuando el cliente escriba (frases separadas por coma)
                    <input value={f.frases} onChange={(e) => cambiar(i, { frases: e.target.value })} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal text-brand-dark" />
                  </label>
                  {f.error && <p role="alert" className="mt-1 text-xs text-red-600">{f.error}</p>}
                  <div className="mt-2 flex gap-2">
                    <button onClick={() => guardar(i)} disabled={f.estado === "guardando" || !f.respuesta.trim()} className="rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{f.estado === "guardando" ? "Guardando…" : "Guardar respuesta"}</button>
                    <button onClick={() => cambiar(i, { estado: "omitida" })} className={boton}>Omitir</button>
                  </div>
                </>
              )}
            </div>
          ))}
          <p className="text-xs text-brand-gray">Para borrar una respuesta guardada, escríbele al bot desde tu número: «saber» y luego «olvidar 1».</p>
        </div>
      )}
    </Panel>
  );
}
