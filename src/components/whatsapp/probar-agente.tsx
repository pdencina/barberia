"use client";

import { useState } from "react";
import { Panel } from "@/components/ui/premium";

interface Resultado { texto: string; etiqueta: string; detalle: string; ok: boolean | null }
const NOMBRES: Record<string, string> = { responder: "Responde", preguntar: "Pregunta", persona: "Te lo pasa a ti", ver_horas: "Muestra horas disponibles", cancelar: "Ofrece cancelar", cambiar: "Ayuda a cambiar la hora", llego: "Avisa que llegó", sin_respuesta: "Sigue con las reglas de siempre" };

/** Prueba del agente inteligente sin enviar nada: un mensaje escrito a mano o los mensajes reales que antes fallaban. */
export function ProbarAgente() {
  const [texto, setTexto] = useState("");
  const [filas, setFilas] = useState<Resultado[]>([]);
  const [avance, setAvance] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function pedir(cuerpo: object, mensaje: string): Promise<boolean> {
    const r = await fetch("/api/agente/chats/probar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (!r?.ok) { setError(j?.error ?? "No se pudo probar"); return false; }
    setFilas((f) => [...f, { texto: mensaje, etiqueta: j.etiqueta, detalle: j.detalle, ok: j.ok }]);
    return true;
  }
  async function uno() {
    const t = texto.trim(); if (!t) return;
    setError(""); setFilas([]); setAvance("Probando…"); await pedir({ texto: t }, t); setAvance(null);
  }
  async function todos() {
    setError(""); setFilas([]); setAvance("Probando…");
    const r = await fetch("/api/agente/chats/probar", { cache: "no-store" }).catch(() => null);
    const casos: string[] = (await r?.json().catch(() => ({})))?.casos ?? [];
    if (!casos.length) setError("No se pudo cargar la prueba");
    for (let i = 0; i < casos.length; i++) { setAvance(`Probando ${i + 1} de ${casos.length}…`); if (!(await pedir({ caso: i }, casos[i]))) break; }
    setAvance(null);
  }
  const conNota = filas.filter((f) => f.ok !== null), bien = conNota.filter((f) => f.ok).length;

  return (
    <Panel title="Probar el agente inteligente" subtitle="No le escribe a nadie ni toca la agenda. Muestra qué haría.">
      <form onSubmit={(e) => { e.preventDefault(); uno(); }} className="flex flex-wrap gap-2">
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} placeholder="Escribe como si fueras un cliente" aria-label="Mensaje de prueba" className="min-w-0 flex-1 rounded-xl border border-gray-200 px-3 py-2 text-base sm:text-sm" />
        <button type="submit" disabled={avance !== null || !texto.trim()} className="rounded-xl bg-brand-dark px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Probar</button>
        <button type="button" onClick={todos} disabled={avance !== null} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-brand-dark disabled:opacity-50">Probar mensajes reales</button>
      </form>
      <p aria-live="polite" className="mt-2 text-sm text-brand-gray">{avance ?? (conNota.length ? `${bien} de ${conNota.length} bien` : "")}</p>
      {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      {filas.length > 0 && (
        <ul className="mt-2 max-h-96 divide-y divide-gray-100 overflow-y-auto">
          {filas.map((f, i) => (
            <li key={i} className="py-2 text-sm">
              <p className="text-brand-dark">«{f.texto}»</p>
              <p className={`mt-0.5 font-semibold ${f.ok === false ? "text-red-700" : f.ok ? "text-emerald-700" : "text-brand-dark"}`}>{f.ok === false ? "✗ " : f.ok ? "✓ " : ""}{NOMBRES[f.etiqueta] ?? f.etiqueta}</p>
              {f.detalle && <p className="mt-0.5 whitespace-pre-line text-brand-gray">{f.detalle}</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
