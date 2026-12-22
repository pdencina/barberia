"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, FileText, X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Panel, ghostButton, inputClass, primaryButton } from "@/components/ui/premium";
import { ACEPTA, CONTADOR, MAX_ARCHIVO, SITUACIONES, TEMAS, enChile, fechaLarga, tituloDia, validarFicha } from "@/lib/asesoria/logica";

const Campo = ({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) => (
  <label className="block space-y-1.5">
    <span className="text-sm font-semibold text-brand-dark">{titulo}</span>
    {ayuda && <span className="block text-xs text-brand-gray">{ayuda}</span>}
    {children}
  </label>
);

// Reserva de los 20 minutos: primero la ficha (lo que el consultor lee antes) y después la hora.
export function ReservarAsesoria({ onListo, onVolver }: { onListo: (casoId: string) => void; onVolver: () => void }) {
  const { showToast } = useToast();
  const [paso, setPaso] = useState<1 | 2>(1);
  const [tema, setTema] = useState("");
  const [f, setF] = useState({ necesidad: "", situacion: "", contador: "", trabajadores: "", plazo: "", preguntas: ["", "", ""] });
  const [archivos, setArchivos] = useState<File[]>([]);
  const [horas, setHoras] = useState<string[] | null>(null);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [modo, setModo] = useState<"video" | "telefono">("video");
  const [telefono, setTelefono] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cargarHoras = async () => {
    setHora("");
    const r = await fetch("/api/asesoria/horas", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json() : null;
    if (!d) showToast("No se pudieron cargar las horas", "error");
    const lista: string[] = d?.horas || [];
    setHoras(lista);
    setDia((x) => (lista.some((h) => enChile(h).dia === x) ? x : lista[0] ? enChile(lista[0]).dia : ""));
  };
  useEffect(() => { if (paso === 2) cargarHoras(); }, [paso]); // eslint-disable-line react-hooks/exhaustive-deps

  const porDia = useMemo(() => {
    const m = new Map<string, string[]>();
    (horas || []).forEach((h) => { const d = enChile(h).dia; m.set(d, [...(m.get(d) || []), h]); });
    return m;
  }, [horas]);

  const seguir = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tema) return showToast("Elige un tema", "error");
    const v = validarFicha(f);
    if (!v.ok) return showToast(v.error, "error");
    setPaso(2);
  };

  const reservar = async () => {
    setEnviando(true);
    try {
      const r = await fetch("/api/asesoria/citas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: tema, ficha: f, starts_at: hora, mode: modo, phone: telefono }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        showToast(d.error || "No se pudo reservar", "error");
        if (r.status === 409) await cargarHoras();
        setEnviando(false);
        return;
      }
      // La reunión ya quedó tomada; si un documento falla, se avisa y se puede reenviar por el chat.
      let fallos = 0;
      for (const a of archivos) {
        const fd = new FormData();
        fd.set("file", a);
        const s = await fetch(`/api/asesoria/${d.case_id}`, { method: "POST", body: fd }).catch(() => null);
        if (!s?.ok) fallos++;
      }
      showToast(fallos ? "Reunión agendada, pero faltó subir un documento. Envíalo por el chat." : "Reunión agendada", fallos ? "error" : "success");
      onListo(d.case_id);
    } catch { showToast("No se pudo reservar. Revisa tu conexión.", "error"); setEnviando(false); }
  };

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => (paso === 2 ? setPaso(1) : onVolver())} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-gray hover:text-brand-dark"><ArrowLeft className="h-4 w-4" /> Volver</button>
      {paso === 1 ? (
        <Panel title="Cuéntanos tu caso" subtitle="Paso 1 de 2. Con esto preparamos la reunión y aprovechas los 20 minutos.">
          <form onSubmit={seguir} className="space-y-4">
            <Campo titulo="Tema">
              <select value={tema} onChange={(e) => setTema(e.target.value)} className={inputClass}><option value="">Elige un tema</option>{TEMAS.map((t) => <option key={t}>{t}</option>)}</select>
            </Campo>
            <Campo titulo="¿Qué necesitas resolver?">
              <textarea rows={4} maxLength={2000} value={f.necesidad} onChange={(e) => setF({ ...f, necesidad: e.target.value })} className={inputClass} placeholder="Ej: me llegó un aviso del SII por el formulario 29 de octubre y no sé si debo pagar multa." />
            </Campo>
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-brand-dark">Tus preguntas para la reunión</p>
              {f.preguntas.map((p, i) => (
                <input key={i} value={p} maxLength={300} aria-label={`Pregunta ${i + 1}`} placeholder={i === 0 ? "Pregunta 1" : `Pregunta ${i + 1} (opcional)`} className={inputClass}
                  onChange={(e) => setF({ ...f, preguntas: f.preguntas.map((x, j) => (j === i ? e.target.value : x)) })} />
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Campo titulo="¿Cómo está formado tu negocio?"><select value={f.situacion} onChange={(e) => setF({ ...f, situacion: e.target.value })} className={inputClass}><option value="">Elige una opción</option>{SITUACIONES.map((t) => <option key={t}>{t}</option>)}</select></Campo>
              <Campo titulo="¿Tienes contador?"><select value={f.contador} onChange={(e) => setF({ ...f, contador: e.target.value })} className={inputClass}><option value="">Elige una opción</option>{CONTADOR.map((t) => <option key={t}>{t}</option>)}</select></Campo>
              <Campo titulo="¿Cuántas personas trabajan contigo? (opcional)"><input value={f.trabajadores} maxLength={40} onChange={(e) => setF({ ...f, trabajadores: e.target.value })} className={inputClass} placeholder="Ej: 2 con contrato y 3 a honorarios" /></Campo>
              <Campo titulo="¿Hay una fecha límite? (opcional)"><input type="date" value={f.plazo} onChange={(e) => setF({ ...f, plazo: e.target.value })} className={inputClass} /></Campo>
            </div>
            <Campo titulo="Documentos (opcional)" ayuda="PDF, fotos, Excel o Word. Hasta 5, de 4 MB cada uno.">
              <input type="file" multiple accept={ACEPTA} className="block w-full text-sm text-brand-gray file:mr-3 file:rounded-xl file:border-0 file:bg-brand-light file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-brand-dark"
                onChange={(e) => {
                  const nuevos = Array.from(e.target.files || []); e.target.value = "";
                  if (nuevos.some((a) => a.size > MAX_ARCHIVO)) showToast("Un archivo pesa más de 4 MB y no se agregó", "error");
                  setArchivos((x) => [...x, ...nuevos.filter((a) => a.size <= MAX_ARCHIVO)].slice(0, 5));
                }} />
            </Campo>
            {archivos.map((a, i) => (
              <div key={i} className="flex items-center gap-2 rounded-xl bg-brand-light px-3 py-2 text-xs text-brand-dark"><FileText className="h-4 w-4 flex-shrink-0" /><span className="min-w-0 flex-1 truncate">{a.name}</span>
                <button type="button" aria-label={`Quitar ${a.name}`} onClick={() => setArchivos(archivos.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button></div>
            ))}
            <button type="submit" className={`${primaryButton} w-full md:w-auto`}>Elegir hora</button>
          </form>
        </Panel>
      ) : (
        <Panel title="Elige tu hora" subtitle="Paso 2 de 2. Horas de Chile. La reunión dura 20 minutos y no tiene costo.">
          {!horas ? <p className="text-sm text-brand-gray">Buscando horas...</p> : !horas.length ? (
            <p className="text-sm text-brand-gray">Por ahora no quedan horas en las próximas dos semanas. Escríbenos por el chat y te ayudamos ahí.</p>
          ) : (
            <div className="space-y-5">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {Array.from(porDia.keys()).map((d) => (
                  <button key={d} type="button" onClick={() => { setDia(d); setHora(""); }} aria-pressed={d === dia}
                    className={`flex-shrink-0 rounded-xl border px-3.5 py-2.5 text-sm font-semibold first-letter:uppercase ${d === dia ? "border-brand-blue bg-brand-blue text-white" : "border-gray-200 bg-white text-brand-dark"}`}>
                    <span className="inline-block first-letter:uppercase">{new Date(d + "T12:00:00Z").toLocaleDateString("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })}</span>
                  </button>
                ))}
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-brand-dark first-letter:uppercase">{dia && tituloDia(dia)}</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                  {(porDia.get(dia) || []).map((h) => (
                    <button key={h} type="button" onClick={() => setHora(h)} aria-pressed={h === hora} className={`h-11 rounded-xl border text-sm font-semibold tabular-nums ${h === hora ? "border-brand-blue bg-brand-blue text-white" : "border-gray-200 bg-white text-brand-dark hover:border-brand-blue/40"}`}>{enChile(h).hora}</button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5"><p className="text-sm font-semibold text-brand-dark">¿Cómo prefieres hablar?</p>
                  <div className="flex gap-2">{([["video", "Videollamada"], ["telefono", "Teléfono"]] as const).map(([v, t]) => (
                    <button key={v} type="button" aria-pressed={modo === v} onClick={() => setModo(v)} className={`h-11 flex-1 rounded-xl border text-sm font-semibold ${modo === v ? "border-brand-blue bg-brand-blue/10 text-brand-blue" : "border-gray-200 bg-white text-brand-dark"}`}>{t}</button>
                  ))}</div></div>
                <Campo titulo="Tu teléfono"><input type="tel" autoComplete="tel" value={telefono} maxLength={30} onChange={(e) => setTelefono(e.target.value)} className={inputClass} placeholder="+56 9 1234 5678" /></Campo>
              </div>
              <button type="button" disabled={!hora || telefono.replace(/\D/g, "").length < 8 || enviando} onClick={reservar} className={`${primaryButton} w-full md:w-auto`}>
                {enviando ? "Reservando..." : hora ? `Reservar ${fechaLarga(hora)}` : "Reservar"}
              </button>
            </div>
          )}
          {horas && !horas.length && <button type="button" onClick={onVolver} className={`${ghostButton} mt-4`}>Ir al chat</button>}
        </Panel>
      )}
    </div>
  );
}
