"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { Panel } from "@/components/ui/premium";
import type { ResultadoAnuncio } from "@/lib/agente/embudo-anuncios";

const plata = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");

/** Cuánta gente trajo cada anuncio al WhatsApp y cuánta terminó reservando, asistiendo y pagando. */
export default function AnunciosPanel() {
  const [dias, setDias] = useState(30);
  const [filas, setFilas] = useState<ResultadoAnuncio[] | null>(null);
  const [recordatorios, setRecordatorios] = useState<ResultadoAnuncio | null>(null);
  const [error, setError] = useState("");
  const [gasto, setGasto] = useState<Record<string, string>>({});
  useEffect(() => {
    let vigente = true; setFilas(null);
    fetch(`/api/agente/anuncios?dias=${dias}`, { cache: "no-store" }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!vigente) return; if (!r.ok) { setError(j.error ?? "No se pudo cargar"); setFilas([]); return; } setError(""); setFilas(j.anuncios ?? []); setRecordatorios(j.recordatorios ?? null); }).catch(() => { if (vigente) { setError("No se pudo cargar"); setFilas([]); } });
    return () => { vigente = false; };
  }, [dias]);

  return (
    <Panel title="Resultado de tus anuncios" subtitle="Personas que llegaron al WhatsApp tocando un anuncio. Cuenta la reserva si la hizo hasta 7 días después, por WhatsApp, por la web o en el local.">
      <div className="mb-3 flex gap-1">
        {[7, 30, 90].map((d) => <button key={d} onClick={() => setDias(d)} aria-pressed={dias === d} className={`rounded-full px-3 py-1 text-xs font-semibold ${dias === d ? "bg-brand-dark text-white" : "border border-gray-200 text-brand-gray"}`}>{d} días</button>)}
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!error && filas === null && <p className="text-sm text-brand-gray">Cargando…</p>}
      {!error && filas?.length === 0 && <div className="flex flex-col items-center gap-2 py-6 text-center text-brand-gray"><Megaphone className="h-7 w-7" /><p className="text-sm">Todavía no llega nadie desde un anuncio. Aparecerán aquí cuando alguien toque un anuncio de Meta que abra el WhatsApp del agente.</p></div>}
      <div className="space-y-3">
        {filas?.map((f) => {
          const g = Number((gasto[f.clave] ?? "").replace(/\D/g, ""));
          const pasos: [string, number, string][] = [["Escribieron", f.escribieron, `${f.nuevos} nuevas`], ["Vieron horas", f.vieronHoras, pct(f.vieronHoras, f.escribieron)], ["Reservaron", f.reservaron, `${pct(f.reservaron, f.escribieron)} · ${f.reservaronNuevos} nuevas`], ["Citas atendidas", f.atendidas, `${f.pendientes} por venir · ${f.anuladas} anuladas`]];
          return (
            <div key={f.clave} className="rounded-xl border border-gray-100 p-3 dark:border-white/10">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-semibold text-brand-dark">{f.nombre}</p><p className="text-lg font-bold text-emerald-700">{plata(f.plata)} <span className="text-xs font-normal text-brand-gray">cobrados</span></p></div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {pasos.map(([t, n, nota]) => <div key={t} className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/5"><p className="text-xl font-bold text-brand-dark">{n}</p><p className="text-xs font-semibold text-brand-dark">{t}</p><p className="text-[11px] text-brand-gray">{nota}</p></div>)}
              </div>
              {f.servicios.length > 0 && <p className="mt-2 text-xs text-brand-gray"><b>Servicios reservados:</b> {f.servicios.map((s) => `${s.nombre} (${s.reservados})`).join(" · ")}</p>}
              {f.curso > 0 && <p className="mt-1 text-xs text-brand-gray">{f.curso} {f.curso === 1 ? "preguntó" : "preguntaron"} por el curso. Las ventas del curso no se suman aquí.</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-brand-gray">
                <label className="inline-flex items-center gap-1">Gastaste en este anuncio $<input inputMode="numeric" value={gasto[f.clave] ?? ""} onChange={(e) => setGasto({ ...gasto, [f.clave]: e.target.value })} placeholder="50.000" className="w-24 rounded-lg border border-gray-200 px-2 py-1" /></label>
                {g > 0 && <span className="font-semibold text-brand-dark">{f.reservaron > 0 ? `Cada persona que reservó te costó ${plata(g / f.reservaron)}` : "Aún sin reservas"} · por cada $1.000 volvieron {plata((f.plata / g) * 1000)}</span>}
              </div>
            </div>
          );
        })}
      </div>
      {recordatorios && <p className="mt-3 rounded-xl bg-gray-50 px-3 py-2 text-xs text-brand-gray dark:bg-white/5"><b className="text-brand-dark">Recordar reserva:</b> {recordatorios.escribieron} {recordatorios.escribieron === 1 ? "persona recordada" : "personas recordadas"} · {recordatorios.reservaron} reservaron · {recordatorios.atendidas} citas atendidas · {plata(recordatorios.plata)} cobrados{recordatorios.servicios.length > 0 && ` · ${recordatorios.servicios.map((s) => `${s.nombre} (${s.reservados})`).join(", ")}`}</p>}
    </Panel>
  );
}
