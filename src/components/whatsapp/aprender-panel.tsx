"use client";

import { useState } from "react";
import { Sparkles, GraduationCap, MessageSquare } from "lucide-react";
import { Panel } from "@/components/ui/premium";

interface Analisis { resumen: string; bien: string[]; fallas: { contacto: string | null; problema: string; solucion: string }[]; pendientes: { contacto: string | null; falta: string }[]; revisadas: number; total: number; ocultas?: number }
interface Pregunta { tema: string; ejemplo: string; pregunta: string; propuesta: string; claves: string[] }
interface Fila extends Pregunta { respuesta: string; frases: string; estado: "" | "guardando" | "guardada" | "omitida"; error: string }

interface Borrador { contacto: string; falta: string; mensaje: string; nota: string; abierta: boolean; telefono: string | null; estado: "" | "enviando" | "enviado" | "omitido"; error: string;
  ia?: "redactar" | "proponer" | "guardar"; aprender?: { tema: string; respuesta: string; frases: string } | null; aprendida?: boolean }

const llamar = async (cuerpo: unknown) => {
  const r = await fetch("/api/agente/chats/aprender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "No se pudo completar");
  return j;
};
const boton = "inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50";

export function AprenderPanel({ nombre, onVer }: { nombre: (contacto: string) => string | null; onVer: (contacto: string) => void }) {
  const [ocupado, setOcupado] = useState<"" | "analizar" | "preguntas" | "solucionar">("");
  const [borradores, setBorradores] = useState<Borrador[] | null>(null);
  const [error, setError] = useState("");
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [filas, setFilas] = useState<Fila[] | null>(null);

  async function pedir(accion: "analizar" | "preguntas") {
    setOcupado(accion); setError(""); setBorradores(null);
    try {
      const j = await llamar({ accion });
      if (accion === "analizar") { setAnalisis(j); setFilas(null); }
      else { setFrases((j.frases ?? []).map((f: { id: string; titulo: string; claves: string[] }) => ({ ...f, estado: "" as const }))); setFilas((j.preguntas as Pregunta[]).map((p) => ({ ...p, respuesta: p.propuesta, frases: p.claves.join(", "), estado: "", error: "" }))); setAnalisis(null); }
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar"); }
    setOcupado("");
  }
  // «Solucionar con asistente OTI»: manda la falla a GitHub para que se corrija el código y se abra un pull request.
  const [oti, setOti] = useState<Record<string, { estado: "enviando" | "enviado" | "error"; texto: string }>>({});
  async function enviarOti(problema: string, solucion: string, clave: string) {
    setOti((o) => ({ ...o, [clave]: { estado: "enviando", texto: "" } }));
    try {
      const r = await fetch("/api/agente/chats/solucionar-oti", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ problema, solucion }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se pudo enviar");
      setOti((o) => ({ ...o, [clave]: { estado: "enviado", texto: j.numero ? `Enviado al asistente OTI (tarea ${j.numero}). Te llegará un aviso cuando esté listo para revisar.` : "Enviado al asistente OTI." } }));
    } catch (e) { setOti((o) => ({ ...o, [clave]: { estado: "error", texto: e instanceof Error ? e.message : "No se pudo enviar" } })); }
  }
  const botonOti = (problema: string, solucion: string, clave: string) => {
    const e = oti[clave];
    return (
      <span className="ml-2 inline-flex flex-wrap items-center gap-1.5 align-middle">
        {e?.estado !== "enviado" && <button onClick={() => enviarOti(problema, solucion, clave)} disabled={e?.estado === "enviando"} className="rounded-lg border border-brand-blue/40 px-2 py-0.5 text-xs font-semibold text-brand-blue hover:bg-brand-blue/5 disabled:opacity-50">{e?.estado === "enviando" ? "Enviando…" : "Solucionar con asistente OTI"}</button>}
        {e?.texto && <span role="status" className={`text-xs ${e.estado === "error" ? "text-red-600" : "text-emerald-700"}`}>{e.texto}</span>}
      </span>
    );
  };
  async function solucionar() {
    if (!analisis) return;
    setOcupado("solucionar"); setError("");
    try {
      const j = await llamar({ accion: "solucionar", pendientes: analisis.pendientes.filter((p) => p.contacto) });
      setBorradores((j.borradores as Borrador[]).map((b) => ({ ...b, estado: "", error: "" })));
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar"); }
    setOcupado("");
  }
  const editar = (i: number, c: Partial<Borrador>) => setBorradores((l) => l && l.map((x, j) => (j === i ? { ...x, ...c } : x)));
  // Cada mensaje lo envía el dueño, uno por uno.
  async function enviar(i: number) {
    const b = borradores?.[i]; if (!b || b.estado || !b.mensaje.trim()) return;
    editar(i, { estado: "enviando", error: "" });
    const r = await fetch("/api/agente/chats/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto: b.contacto, texto: b.mensaje }) });
    const j = await r.json().catch(() => ({}));
    editar(i, r.ok ? { estado: "enviado" } : { estado: "", error: j.error ?? "No se pudo enviar" });
  }
  async function redactar(i: number) {
    const b = borradores?.[i]; if (!b || b.ia) return;
    editar(i, { ia: "redactar", error: "" });
    try { const j = await llamar({ accion: "redactar", contacto: b.contacto, falta: b.falta, texto: b.mensaje }); editar(i, { ia: undefined, mensaje: j.mensaje }); }
    catch (e) { editar(i, { ia: undefined, error: e instanceof Error ? e.message : "No se pudo redactar" }); }
  }
  async function proponer(i: number) {
    const b = borradores?.[i]; if (!b || b.ia) return;
    editar(i, { ia: "proponer", error: "", aprendida: false });
    try { const j = await llamar({ accion: "proponer", contacto: b.contacto, falta: b.falta, texto: b.mensaje }); editar(i, { ia: undefined, aprender: { tema: j.tema, respuesta: j.respuesta, frases: (j.claves as string[]).join(", ") } }); }
    catch (e) { editar(i, { ia: undefined, error: e instanceof Error ? e.message : "No se pudo preparar" }); }
  }
  async function confirmarAprender(i: number) {
    const a = borradores?.[i]?.aprender; if (!a) return;
    editar(i, { ia: "guardar", error: "" });
    try { await llamar({ accion: "guardar", tema: a.tema, respuesta: a.respuesta, claves: a.frases.split(",") }); editar(i, { ia: undefined, aprender: null, aprendida: true }); }
    catch (e) { editar(i, { ia: undefined, error: e instanceof Error ? e.message : "No se pudo guardar" }); }
  }
  const [frases, setFrases] = useState<{ id: string; titulo: string; claves: string[]; estado: "" | "guardando" | "guardada" }[]>([]);
  async function sumar(i: number) {
    const f = frases[i]; if (!f || f.estado) return;
    const poner = (estado: "" | "guardando" | "guardada") => setFrases((l) => l.map((x, j) => (j === i ? { ...x, estado } : x)));
    poner("guardando");
    try { await llamar({ accion: "sumar_frases", id: f.id, claves: f.claves }); poner("guardada"); }
    catch (e) { poner(""); setError(e instanceof Error ? e.message : "No se pudo guardar"); }
  }
  // «Ya lo resolví»: cierra el caso (no le escribe al cliente) y no vuelve a salir en el análisis.
  async function resuelto(contacto: string) {
    const r = await fetch("/api/agente/chats/cerrar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto }) });
    if (!r.ok) { setError("No se pudo marcar como resuelto"); return; }
    setError("");
    setAnalisis((a) => a && { ...a, fallas: a.fallas.filter((x) => x.contacto !== contacto), pendientes: a.pendientes.filter((x) => x.contacto !== contacto) });
    setBorradores((l) => l && l.filter((x) => x.contacto !== contacto));
  }
  async function guardarTodas() { for (let i = 0; i < (filas?.length ?? 0); i++) if (!filas![i].estado && filas![i].respuesta.trim()) await guardar(i); }
  const listo = (contacto: string | null) => contacto && <button onClick={() => resuelto(contacto)} className="ml-2 rounded-lg border border-gray-200 px-2 py-0.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50">Ya lo resolví</button>;
  const cambiar = (i: number, c: Partial<Fila>) => setFilas((f) => f && f.map((x, j) => (j === i ? { ...x, ...c } : x)));
  async function guardar(i: number) {
    const f = filas?.[i]; if (!f) return;
    cambiar(i, { estado: "guardando", error: "" });
    try { await llamar({ accion: "guardar", tema: f.tema, respuesta: f.respuesta, claves: f.frases.split(",") }); cambiar(i, { estado: "guardada" }); }
    catch (e) { cambiar(i, { estado: "", error: e instanceof Error ? e.message : "No se pudo guardar" }); }
  }
  const ver = (contacto: string | null) => contacto && <button onClick={() => onVer(contacto)} className="ml-1 text-xs font-semibold text-brand-blue underline">{nombre(contacto) ?? "Ver chat"}</button>;

  return (
    <Panel title="Mejorar el agente" subtitle="La IA revisa las conversaciones. A los clientes solo les llega lo que tú envíes.">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => pedir("analizar")} disabled={!!ocupado} className={boton}><Sparkles className="h-4 w-4" />{ocupado === "analizar" ? "Analizando… (puede tardar un minuto)" : "Analizar todas las respuestas de hoy"}</button>
        <button onClick={() => pedir("preguntas")} disabled={!!ocupado} className={boton}><GraduationCap className="h-4 w-4" />{ocupado === "preguntas" ? "Preparando preguntas…" : "Aprender de las respuestas"}</button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {analisis && (
        <div className="mt-3 space-y-3 text-sm text-brand-dark">
          <p>{analisis.resumen}</p>
          <p className="text-xs text-brand-gray">Revisadas {analisis.revisadas} de {analisis.total} conversaciones de hoy.{analisis.ocultas ? ` No muestro ${analisis.ocultas} ya resueltas (las respondiste, las cerraste o su hora ya cambió en la agenda).` : ""}</p>
          {analisis.fallas.length > 0 && <div><p className="font-semibold text-red-700">Para corregir</p><ul className="list-disc space-y-1 pl-5">{analisis.fallas.map((f, i) => <li key={i}>{f.problema}{f.solucion && <span className="text-brand-gray"> → {f.solucion}</span>}{ver(f.contacto)}{listo(f.contacto)}{botonOti(f.problema, f.solucion, `f${i}`)}</li>)}</ul></div>}
          {analisis.pendientes.length > 0 && <div><p className="font-semibold text-amber-700">Siguen esperando</p><ul className="list-disc space-y-1 pl-5">{analisis.pendientes.map((f, i) => <li key={i}>{f.falta}{ver(f.contacto)}{listo(f.contacto)}</li>)}</ul></div>}
          {analisis.pendientes.some((p) => p.contacto) && !borradores && <button onClick={solucionar} disabled={!!ocupado} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><MessageSquare className="h-4 w-4" />{ocupado === "solucionar" ? "Preparando los mensajes…" : "Solucionar (escribirle a las personas)"}</button>}
          {borradores && (
            <div className="space-y-3">
              <p className="font-semibold">Mensajes listos para revisar. Nada se envía hasta que toques «Enviar».</p>
              {borradores.map((b, i) => b.estado === "omitido" ? null : (
                <div key={b.contacto} className="rounded-xl border border-gray-200 p-3">
                  <p className="font-semibold">{nombre(b.contacto) ?? (b.telefono ? `+${b.telefono}` : "Cliente")}{ver(b.contacto)}</p>
                  <p className="text-xs text-brand-gray">Pendiente: {b.falta}</p>
                  {b.nota && <p className="mt-1 text-xs text-amber-700">Revisa antes: {b.nota}</p>}
                  {b.estado === "enviado" && <p role="status" className="mt-2 text-emerald-700">Enviado ✅</p>}
                  <textarea aria-label="Mensaje para el cliente" value={b.mensaje} onChange={(e) => editar(i, { mensaje: e.target.value })} readOnly={b.estado === "enviado"} maxLength={1000} rows={3} placeholder="Escribe la respuesta o la idea y toca «Analizar y redactar»." className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
                  {!b.abierta && b.estado !== "enviado" && <p className="mt-1 text-xs text-red-600">Pasaron más de 24 horas: WhatsApp no deja enviarlo desde aquí.{b.telefono && <> <a href={`https://wa.me/${b.telefono}?text=${encodeURIComponent(b.mensaje)}`} target="_blank" rel="noreferrer" className="font-semibold underline">Abrir en tu WhatsApp</a></>}</p>}
                  {b.error && <p role="alert" className="mt-1 text-xs text-red-600">{b.error}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {b.estado !== "enviado" && <button onClick={() => enviar(i)} disabled={!b.abierta || b.estado === "enviando" || !!b.ia || !b.mensaje.trim()} className="rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{b.estado === "enviando" ? "Enviando…" : "Enviar"}</button>}
                    {b.estado !== "enviado" && <button onClick={() => redactar(i)} disabled={!!b.ia || !!b.estado} className={boton}><Sparkles className="h-4 w-4" />{b.ia === "redactar" ? "Redactando…" : "Analizar y redactar"}</button>}
                    <button onClick={() => proponer(i)} disabled={!!b.ia || !b.mensaje.trim()} className={boton}><GraduationCap className="h-4 w-4" />{b.ia === "proponer" ? "Preparando…" : "Aprender de esta respuesta"}</button>
                    {b.estado !== "enviado" && <button onClick={() => resuelto(b.contacto)} className={boton}>Ya lo resolví</button>}
                  </div>
                  {b.aprendida && <p role="status" className="mt-2 text-emerald-700">Aprendida. El agente la usará cuando le escriban algo así.</p>}
                  {b.aprender && (
                    <div className="mt-3 rounded-xl border border-brand-blue/40 bg-brand-blue/5 p-3">
                      <p className="font-semibold">Esto aprenderá (revísalo)</p>
                      <label className="mt-2 block text-xs font-semibold text-brand-gray">Respuesta para cualquier cliente
                        <textarea value={b.aprender.respuesta} onChange={(e) => editar(i, { aprender: { ...b.aprender!, respuesta: e.target.value } })} maxLength={700} rows={3} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal text-brand-dark" />
                      </label>
                      <label className="mt-2 block text-xs font-semibold text-brand-gray">Cuando el cliente escriba (frases separadas por coma)
                        <input value={b.aprender.frases} onChange={(e) => editar(i, { aprender: { ...b.aprender!, frases: e.target.value } })} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal text-brand-dark" />
                      </label>
                      <div className="mt-2 flex gap-2">
                        <button onClick={() => confirmarAprender(i)} disabled={b.ia === "guardar"} className="rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{b.ia === "guardar" ? "Guardando…" : "Guardar respuesta"}</button>
                        <button onClick={() => editar(i, { aprender: null })} className={boton}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {analisis.bien.length > 0 && <div><p className="font-semibold text-emerald-700">Funcionó bien</p><ul className="list-disc pl-5">{analisis.bien.map((b, i) => <li key={i}>{b}</li>)}</ul></div>}
          <button onClick={() => { setAnalisis(null); setBorradores(null); }} className="text-xs text-brand-gray underline">Cerrar análisis</button>
        </div>
      )}

      {filas && (
        <div className="mt-3 space-y-3">
          {filas.length === 0 && <p className="text-sm text-brand-gray">No encontré nada nuevo que aprender en los últimos 14 días.</p>}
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
          {filas.filter((f) => !f.estado && f.respuesta.trim()).length > 1 && <button onClick={guardarTodas} className="rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white">Guardar todas las que tienen respuesta</button>}
          {frases.length > 0 && <p className="pt-1 text-sm font-semibold text-brand-dark">Otras formas en que la gente pregunta lo que ya sabe</p>}
          {frases.map((f, i) => (
            <div key={f.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 p-3 text-sm">
              <span className="min-w-0 flex-1"><b>{f.titulo}</b>: {f.claves.map((c) => `«${c}»`).join(", ")}</span>
              {f.estado === "guardada" ? <span role="status" className="text-emerald-700">Agregadas ✅</span> : <button onClick={() => sumar(i)} disabled={!!f.estado} className={boton}>Agregar frases</button>}
            </div>
          ))}
          <p className="text-xs text-brand-gray">Para borrar una respuesta guardada, escríbele al bot desde tu número: «saber» y luego «olvidar 1».</p>
        </div>
      )}
    </Panel>
  );
}
