"use client";

import { useState } from "react";

import { BarChart3, CalendarRange, Clock, Sparkles, X } from "lucide-react";
import { DIAS, horariosFlojos, nivelesPorDia, type DemandMap } from "@/lib/demand-map";
import type { AjustesPlan } from "@/lib/membresias";

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const hNum = (s: string) => (s ? Number(s.slice(0, 2)) : NaN);
const corta = (f: string) => (f ? new Date(f + "T12:00:00").toLocaleDateString("es-CL", { day: "numeric", month: "short" }) : "…");
const FRANJAS: Array<[string, number, number]> = [["Mañana", 9, 13], ["Tarde", 13, 18], ["Noche", 18, 21]];

// Paso «¿Cuándo vale?»: fechas, días y horario sobre un mapa de calor de la semana (lo lento en claro, lo lleno en oscuro).
export function CuandoVale({ st, ajustar, mapa }: { st: AjustesPlan; ajustar: (p: Partial<AjustesPlan>) => void; mapa: DemandMap | null }) {
  const [verMapa, setVerMapa] = useState(false);
  const niveles = mapa ? nivelesPorDia(mapa) : null;
  const diasLentos = niveles ? Array.from(niveles.entries()).filter(([, v]) => v.nivel === "flojo").map(([d]) => d) : [];
  const flojos = mapa ? horariosFlojos(mapa, [], 4) : [];
  const celda = new Map((mapa?.cells || []).map((c) => [`${c.dow}-${c.hour}`, c.avg]));
  const abiertas = new Set(mapa?.abiertas || []);
  const horas = mapa?.horas?.length ? mapa.horas : Array.from({ length: 12 }, (_, i) => 9 + i);
  const max = Math.max(1, ...Array.from(celda.values()));
  const desde = hNum(st.horaDesde), hasta = hNum(st.horaHasta);
  const enHorario = (h: number) => !isNaN(desde) && !isNaN(hasta) && h >= desde && h < hasta;
  const toggleDia = (d: number) => ajustar({ dias: st.dias.includes(d) ? st.dias.filter((x) => x !== d) : [...st.dias, d].sort() });
  const franja = (a: number, b: number) => (desde === a && hasta === b ? ajustar({ horaDesde: "", horaHasta: "" }) : ajustar({ horaDesde: hh(a), horaHasta: hh(b) }));
  // Tocar una celda: marca ese día y estira el horario hasta cubrir esa hora.
  const tocar = (d: number, h: number) => ajustar({
    dias: st.dias.includes(d) ? st.dias : [...st.dias, d].sort(),
    horaDesde: !isNaN(desde) && desde <= h ? st.horaDesde : hh(h),
    horaHasta: !isNaN(hasta) && hasta > h ? st.horaHasta : hh(h + 1),
  });
  const pill = (on: boolean) => `rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${on ? "bg-brand-dark text-white shadow-sm" : "bg-gray-100 text-brand-gray hover:bg-gray-200"}`;

  const resumen = [
    st.rangos.length ? st.rangos.map((r) => `${corta(r.desde)} – ${corta(r.hasta)}`).join(", ") : "Todo el año",
    st.dias.length ? st.dias.map((d) => DIAS[d - 1]).join(", ") : "todos los días",
    st.horaDesde && st.horaHasta ? `${st.horaDesde} a ${st.horaHasta}` : "a cualquier hora",
  ].join(" · ");

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-brand-blue/10 to-transparent px-4 py-3 text-sm font-medium text-brand-dark">{resumen}</div>

      {/* Fechas */}
      <div>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-gray"><CalendarRange className="h-4 w-4" /> Fechas</div>
        <div className="flex flex-wrap gap-2">
          {st.rangos.map((r, i) => (
            <div key={i} className="flex items-center gap-1 rounded-2xl border border-gray-200 bg-white py-1 pl-3 pr-1 shadow-sm">
              <input type="date" aria-label="Desde" className="bg-transparent text-sm outline-none" value={r.desde} onChange={(e) => ajustar({ rangos: st.rangos.map((x, j) => (j === i ? { ...x, desde: e.target.value } : x)) })} />
              <span className="text-gray-300">→</span>
              <input type="date" aria-label="Hasta" className="bg-transparent text-sm outline-none" value={r.hasta} min={r.desde || undefined} onChange={(e) => ajustar({ rangos: st.rangos.map((x, j) => (j === i ? { ...x, hasta: e.target.value } : x)) })} />
              <button type="button" aria-label="Quitar" onClick={() => ajustar({ rangos: st.rangos.filter((_, j) => j !== i) })} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <button type="button" onClick={() => ajustar({ rangos: [...st.rangos, { desde: "", hasta: "" }] })} className="rounded-2xl border border-dashed border-gray-300 px-4 py-2 text-sm font-semibold text-brand-blue hover:border-brand-blue">+ Rango de fechas</button>
        </div>
      </div>

      {/* Días y horario */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-gray"><Clock className="h-4 w-4" /> Días y horario</div>
          {mapa && <button type="button" onClick={() => setVerMapa(true)} className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/5"><BarChart3 className="h-3.5 w-3.5" /> Ver mapa de demanda</button>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DIAS.map((d, i) => (
            <button key={d} type="button" onClick={() => toggleDia(i + 1)} className={`relative ${pill(st.dias.includes(i + 1))}`}>
              {d}{diasLentos.includes(i + 1) && <span title="Día lento" className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-white" />}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {FRANJAS.map(([l, a, b]) => <button key={l} type="button" className={pill(desde === a && hasta === b)} onClick={() => franja(a, b)}>{l}</button>)}
          <span className="mx-1 text-gray-300">|</span>
          <input type="time" aria-label="Desde" className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-brand-dark outline-none" value={st.horaDesde} onChange={(e) => ajustar({ horaDesde: e.target.value })} />
          <span className="text-xs text-gray-400">a</span>
          <input type="time" aria-label="Hasta" className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-brand-dark outline-none" value={st.horaHasta} onChange={(e) => ajustar({ horaHasta: e.target.value })} />
          {(st.dias.length > 0 || st.horaDesde) && <button type="button" className="px-2 text-xs font-semibold text-brand-gray hover:text-brand-dark" onClick={() => ajustar({ dias: [], horaDesde: "", horaHasta: "" })}>Limpiar</button>}
        </div>
      </div>

      {/* Mapa de demanda: solo de apoyo, en una ventana */}
      {verMapa && mapa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={() => setVerMapa(false)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div><p className="font-bold text-brand-dark">Mapa de demanda</p><p className="text-xs text-brand-gray">Últimas 8 semanas. Toca una celda para elegirla.</p></div>
              <button type="button" aria-label="Cerrar" onClick={() => setVerMapa(false)} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-[3px]" style={{ gridTemplateColumns: `2.5rem repeat(7, minmax(0, 1fr))` }}>
              <span />
              {DIAS.map((d, i) => <span key={d} className={`text-center text-[10px] font-bold ${st.dias.includes(i + 1) ? "text-brand-blue" : "text-brand-gray"}`}>{d}{diasLentos.includes(i + 1) ? " •" : ""}</span>)}
              {horas.map((h) => (
                <div key={h} className="contents">
                  <span className={`pr-1 text-right text-[10px] leading-4 tabular-nums ${enHorario(h) ? "font-bold text-brand-blue" : "text-gray-400"}`}>{hh(h)}</span>
                  {DIAS.map((_, i) => {
                    const d = i + 1;
                    const abierta = abiertas.has(`${d}-${h}`);
                    const v = celda.get(`${d}-${h}`) || 0;
                    const elegida = (st.dias.length === 0 || st.dias.includes(d)) && (st.horaDesde ? enHorario(h) : st.dias.includes(d));
                    return (
                      <button key={d} type="button" disabled={!abierta} onClick={() => tocar(d, h)} title={abierta ? `${DIAS[i]} ${hh(h)}: ${v.toFixed(1)} reservas por semana` : "Cerrado"}
                        className={`h-4 rounded-[4px] ${!abierta ? "" : elegida ? "ring-[1.5px] ring-brand-blue" : "hover:ring-1 hover:ring-gray-300"}`}
                        style={abierta ? { backgroundColor: `rgba(15, 118, 110, ${0.08 + (v / max) * 0.72})` } : undefined} />
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] text-brand-gray">
              <span className="flex items-center gap-1.5">Menos <span className="h-2 w-12 rounded-full bg-gradient-to-r from-teal-700/10 to-teal-700/80" /> Más</span>
              <span>• día lento</span>
            </div>
          </div>
        </div>
      )}

      {/* Sugerencia */}
      {(diasLentos.length > 0 || flojos.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3">
          <Sparkles className="h-5 w-5 flex-shrink-0 text-amber-500" />
          <p className="min-w-0 flex-1 text-sm text-amber-900">
            <b>Sugerencia:</b> llena tus horas más tranquilas
            {diasLentos.length > 0 && <> ({diasLentos.map((d) => DIAS[d - 1]).join(", ")})</>}.
          </p>
          {diasLentos.length > 0 && <button type="button" onClick={() => ajustar({ dias: diasLentos })} className="rounded-full bg-amber-500 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-600">Usar días lentos</button>}
        </div>
      )}
    </div>
  );
}
