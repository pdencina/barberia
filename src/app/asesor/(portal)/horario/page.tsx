"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, ghostButton, inputClass, primaryButton } from "@/components/ui/premium";
import { enChile, tituloDia, validarTramos, type Tramo } from "@/lib/asesoria/logica";

const DIAS = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]] as const;
const HORAS = Array.from({ length: 24 * 3 }, (_, i) => `${String(Math.floor(i / 3)).padStart(2, "0")}:${["00", "20", "40"][i % 3]}`);

export default function HorarioPage() {
  const { showToast } = useToast();
  const [tramos, setTramos] = useState<Tramo[] | null>(null);
  const [dias, setDias] = useState<string[]>([]);
  const [enlace, setEnlace] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/asesor/perfil", { cache: "no-store" }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setTramos(d.tramos); setDias(d.diasLibres); setEnlace(d.enlace); }).catch((e) => setError(e.message || "No se pudo cargar."));
  }, []);
  if (error) return <p role="alert" className="text-sm text-red-500">{error}</p>;
  if (!tramos) return <p className="text-sm text-brand-gray">Cargando...</p>;

  const cambiar = (i: number, c: Partial<Tramo>) => setTramos(tramos.map((t, j) => (j === i ? { ...t, ...c } : t)));
  const guardar = async () => {
    const v = validarTramos(tramos);
    if (!v.ok) return showToast(v.error, "error");
    setGuardando(true);
    const r = await fetch("/api/asesor/perfil", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tramos, diasLibres: dias, enlace }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setGuardando(false);
    showToast(r?.ok ? "Horario guardado" : d?.error || "No se pudo guardar", r?.ok ? "success" : "error");
  };
  const hora = (v: string, on: (v: string) => void, nombre: string) => <select aria-label={nombre} value={v} onChange={(e) => on(e.target.value)} className={`${inputClass} !w-auto tabular-nums`}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Mi horario" subtitle="Los negocios solo pueden reservar dentro de estas horas (hora de Chile)." />
      <Panel title="Semana">
        <ul className="divide-y divide-gray-100">
          {DIAS.map(([n, nombre]) => (
            <li key={n} className="flex flex-col gap-2 py-3 md:flex-row md:items-start md:gap-4">
              <p className="w-28 pt-2 text-sm font-semibold text-brand-dark">{nombre}</p>
              <div className="flex-1 space-y-2">
                {!tramos.some((t) => t.weekday === n) && <p className="pt-2 text-sm text-brand-gray">Sin atención</p>}
                {tramos.map((t, i) => t.weekday === n && (
                  <div key={i} className="flex items-center gap-2">{hora(t.start_time, (v) => cambiar(i, { start_time: v }), `${nombre}, desde`)}<span className="text-sm text-brand-gray">a</span>{hora(t.end_time, (v) => cambiar(i, { end_time: v }), `${nombre}, hasta`)}
                    <button type="button" aria-label="Quitar tramo" onClick={() => setTramos(tramos.filter((_, j) => j !== i))} className="p-2 text-brand-gray hover:text-red-500"><X className="h-4 w-4" /></button></div>
                ))}
              </div>
              <button type="button" onClick={() => { const hay = tramos.some((t) => t.weekday === n); setTramos([...tramos, { weekday: n, start_time: hay ? "15:00" : "09:00", end_time: hay ? "18:00" : "13:00" }]); }} className={`${ghostButton} self-start !px-3 !py-2 !text-xs`}><Plus className="h-3.5 w-3.5" />Agregar horas</button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Días libres" subtitle="Feriados, vacaciones o días en que no atiendes. Las reuniones ya tomadas se mantienen.">
        <input type="date" aria-label="Agregar día libre" min={enChile(Date.now()).dia} value="" onChange={(e) => { const d = e.target.value; if (d && !dias.includes(d)) setDias([...dias, d].sort()); }} className={`${inputClass} md:!w-56`} />
        <div className="mt-3 flex flex-wrap gap-2">{dias.map((d) => <span key={d} className="inline-flex items-center gap-2 rounded-full bg-brand-light px-3 py-1.5 text-xs font-semibold text-brand-dark">{tituloDia(d)}<button type="button" aria-label={`Quitar ${tituloDia(d)}`} onClick={() => setDias(dias.filter((x) => x !== d))}><X className="h-3.5 w-3.5" /></button></span>)}</div>
      </Panel>
      <Panel title="Videollamada" subtitle="Tu sala de Meet, Zoom o Teams. Se usa en cada reunión nueva por video.">
        <input type="url" aria-label="Enlace de tu sala" value={enlace} onChange={(e) => setEnlace(e.target.value)} placeholder="https://meet.google.com/..." className={inputClass} />
      </Panel>
      <button type="button" onClick={guardar} disabled={guardando} className={primaryButton}>{guardando ? "Guardando..." : "Guardar"}</button>
    </div>
  );
}
