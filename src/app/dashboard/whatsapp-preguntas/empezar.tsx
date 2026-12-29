"use client";
// Activación guiada: qué falta, conversar con el agente en modo de prueba y encenderlo.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Circle, RotateCcw, Send } from "lucide-react";
import { Panel } from "@/components/ui/premium";

interface Paso { clave: string; titulo: string; listo: boolean; detalle: string; necesario: boolean; enlace?: string }
interface Estado { pasos: Paso[]; faltan: string[]; conectado: boolean; encendido: boolean; menu: string[]; tokens: { usados: number; tope: number } | null; resultados: { respondidos: number; reservas: number; aPersona: number } }
interface Linea { de: "cliente" | "agente" | "nota"; texto: string; opciones?: { id: string; titulo: string }[] }
const negritas = (t: string) => t.split(/(\*[^*\n]+\*)/).map((x, i) => (/^\*[^*\n]+\*$/.test(x) ? <b key={i}>{x.slice(1, -1)}</b> : x));
const miles = (n: number) => n.toLocaleString("es-CL");
const PRUEBAS = ["Hola", "Precios", "¿Dónde están?", "Quiero reservar", "Quiero cancelar mi hora"];

export default function Empezar({ irA }: { irA: (tab: "clasica" | "avanzado" | "botones") => void }) {
  const [e, setE] = useState<Estado | null>(null);
  const [error, setError] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [memoria, setMemoria] = useState<unknown>(null);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const hilo = useRef<HTMLDivElement>(null);
  const cargar = useCallback(async () => {
    const r = await fetch("/api/agente/activacion", { cache: "no-store" }); const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j.error ?? "No se pudo cargar"); else { setE(j); setError(""); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { const el = hilo.current; if (el) el.scrollTop = el.scrollHeight; }, [lineas]);

  async function decir(m: { texto: string } | { boton: string; titulo: string }) {
    const dicho = "boton" in m ? m.titulo : m.texto.trim(); if (!dicho || ocupado) return;
    setOcupado(true); setTexto(""); setLineas((l) => [...l.map((x) => ({ ...x, opciones: undefined })), { de: "cliente", texto: dicho }]);
    const r = await fetch("/api/agente/activacion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...("boton" in m ? { boton: m.boton } : { texto: dicho }), memoria }) });
    const j = await r.json().catch(() => ({})); setOcupado(false);
    if (!r.ok) { setLineas((l) => [...l, { de: "nota", texto: j.error ?? "No se pudo probar" }]); return; }
    setMemoria(j.memoria);
    setLineas((l) => [...l, ...(j.mensajes as { texto: string; opciones: Linea["opciones"] }[]).map((x) => ({ de: "agente" as const, ...x })),
      ...(j.reservo ? [{ de: "nota" as const, texto: "En la prueba no se agenda nada. Con un cliente real, la hora quedaría en tu calendario." }] : []),
      ...(j.avisaEquipo ? [{ de: "nota" as const, texto: "Aquí el agente te avisaría a ti. Si lo preguntan seguido, agrega la respuesta en «Preguntas»." }] : [])]);
  }
  async function encender() {
    if (!e || !window.confirm(e.encendido ? "¿Apagar el agente? Tus clientes dejarán de recibir respuestas automáticas." : "¿Encender el agente? Desde ahora responderá a tus clientes por WhatsApp.")) return;
    const r = await fetch("/api/agente/activacion", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ encendido: !e.encendido }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) { setError(j.error ?? "No se pudo guardar"); return; }
    cargar();
  }
  if (!e) return <p className="text-sm text-brand-gray">{error || "Cargando…"}</p>;
  const listos = e.pasos.filter((p) => p.listo).length, r = e.resultados;
  const dentro: Record<string, "clasica" | "avanzado"> = { preguntas: "clasica", ia: "avanzado" };
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Lo que el agente ya sabe" subtitle={`${listos} de ${e.pasos.length} listo. Sale de lo que ya tienes en re-booking`}>
          <ul className="divide-y divide-gray-100 dark:divide-white/10">
            {e.pasos.map((p) => (
              <li key={p.clave} className="flex items-start gap-3 py-2.5">
                <span className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${p.listo ? "bg-emerald-500 text-white" : p.necesario ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-400"}`}>{p.listo ? <Check className="h-3 w-3" /> : <Circle className="h-2 w-2" />}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-brand-dark">{p.titulo}{!p.listo && !p.necesario && <span className="ml-1.5 text-xs font-normal text-brand-gray">opcional</span>}</span><span className="block text-xs text-brand-gray">{p.detalle}</span></span>
                {dentro[p.clave] ? <button onClick={() => irA(dentro[p.clave])} className="text-xs font-semibold text-brand-blue">{p.listo ? "Ver" : "Completar"}</button> : p.enlace && <a href={p.enlace} className="text-xs font-semibold text-brand-blue">{p.listo ? "Ver" : "Completar"}</a>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-brand-gray">Botones del menú: Reservar hora, {e.menu.length ? `${e.menu.join(", ")}, ` : ""}Otras preguntas. <button onClick={() => irA("botones")} className="font-semibold text-brand-blue">Cambiar</button></p>
          <div className="mt-3 rounded-xl bg-brand-blue/5 p-3 text-xs text-brand-dark">
            <p><b>Cuánto cuesta.</b> {e.tokens ? `Inteligencia artificial: ${miles(e.tokens.usados)} de ${miles(e.tokens.tope)} tokens usados este mes. Al llegar al tope sigue respondiendo con tus datos y botones.` : "La inteligencia artificial tiene un tope mensual."} Lo que cobre Meta por mensajes va a la cuenta de Meta de tu negocio.</p>
            <p className="mt-1.5"><b>Meta.</b> Cada número tiene 1.000 respuestas gratis al mes; desde ahí Meta cobra por mensaje y, sin tarjeta cargada, deja de entregarlas. Las plantillas, como los recordatorios, se cobran aparte. <a href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue">Agregar tarjeta en Meta</a></p>
          </div>
          <button onClick={encender} disabled={!e.encendido && e.faltan.length > 0} className={`mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-semibold disabled:bg-gray-100 disabled:text-gray-400 ${e.encendido ? "border border-gray-200 text-brand-dark" : "bg-brand-blue text-white"}`}>{e.encendido ? "Apagar agente" : "Encender agente"}</button>
          {!e.encendido && e.faltan.length > 0 && <p className="mt-1.5 text-center text-xs text-brand-gray">Falta: {e.pasos.filter((p) => e.faltan.includes(p.clave)).map((p) => p.titulo.toLowerCase()).join(", ")}.</p>}
        </Panel>

        <Panel title="Pruébalo como cliente" subtitle="Responde con tus datos y horas reales. No envía WhatsApp ni agenda nada">
          <div ref={hilo} aria-live="polite" className="h-[24rem] space-y-2 overflow-y-auto rounded-xl bg-gray-50 p-3 dark:bg-black/20">
            {lineas.length === 0 && <div className="flex h-full flex-wrap content-center justify-center gap-2">{PRUEBAS.map((p) => <button key={p} onClick={() => decir({ texto: p })} className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50">{p}</button>)}</div>}
            {lineas.map((l, i) => l.de === "nota" ? <p key={i} className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">{l.texto}</p> : (
              <div key={i} className={`flex ${l.de === "cliente" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm shadow-sm ${l.de === "cliente" ? "bg-[#d9fdd3] text-[#111b21]" : "bg-white text-brand-dark dark:bg-brand-white"}`}>
                  {negritas(l.texto)}
                  {l.opciones && l.opciones.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{l.opciones.map((o) => <button key={o.id} disabled={ocupado} onClick={() => decir({ boton: o.id, titulo: o.titulo })} className="rounded-full border border-brand-blue/40 px-3 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/5">{o.titulo}</button>)}</div>}
                </div>
              </div>
            ))}
            {ocupado && <p className="text-xs text-brand-gray">Escribiendo…</p>}
          </div>
          <form onSubmit={(ev) => { ev.preventDefault(); decir({ texto }); }} className="mt-2 flex gap-2">
            <input value={texto} onChange={(ev) => setTexto(ev.target.value)} maxLength={300} placeholder="Escribe como un cliente" aria-label="Mensaje de prueba" className="min-w-0 flex-1 rounded-xl border border-gray-200 px-3 py-2 text-base sm:text-sm" />
            <button type="submit" disabled={ocupado || !texto.trim()} aria-label="Enviar prueba" className="rounded-xl bg-brand-blue px-3 text-white disabled:opacity-50"><Send className="h-4 w-4" /></button>
            <button type="button" onClick={() => { setLineas([]); setMemoria(null); }} aria-label="Empezar de nuevo" title="Empezar de nuevo" className="rounded-xl border border-gray-200 px-3 text-brand-gray"><RotateCcw className="h-4 w-4" /></button>
          </form>
        </Panel>
      </div>
      <Panel title="Resultados de este mes" action={<a href="/dashboard/whatsapp-indicadores" className="text-xs font-semibold text-brand-blue">Ver detalle</a>}>
        <div className="grid grid-cols-3 gap-2">{[["Mensajes respondidos", r.respondidos], ["Reservas cerradas", r.reservas], ["Pasaron a una persona", r.aPersona]].map(([t, v]) => <div key={t} className="rounded-xl bg-brand-blue/5 p-3"><p className="text-2xl font-bold text-brand-dark">{miles(Number(v))}</p><p className="text-xs leading-tight text-brand-gray">{t}</p></div>)}</div>
      </Panel>
    </div>
  );
}
