"use client";

import { useEffect, useState } from "react";

interface Datos { canales: string[]; total: Record<string, number>; totalClientes: number; semanas: Array<Record<string, any> & { lunes: string; total: number }> }

const COLOR: Record<string, string> = {
  "Google Maps": "bg-green-400", "Anuncio Meta": "bg-blue-500", "Instagram / Facebook": "bg-pink-400", "Vecinos": "bg-teal-400",
  "Recomendación": "bg-amber-400", "Otro": "bg-slate-400", "Sin respuesta": "bg-gray-300",
};
const fechaCorta = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });

// Cifra limpia de clientes nuevos de verdad: sin fichas repetidas ni familiares que comparten celular.
export function NuevosReales() {
  const [d, setD] = useState<Datos | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/clientes/nuevos-reales?semanas=12").then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j?.error || "Error"); setD(j); }).catch((e) => setErr(e.message));
  }, []);
  if (err) return <div className="rounded-2xl border border-gray-100 bg-white p-4 text-sm text-gray-500">Clientes realmente nuevos: {err}</div>;
  if (!d) return null;
  const max = Math.max(...d.semanas.map((s) => s.total), 1);
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold text-gray-900">Clientes realmente nuevos</h2>
        <p className="text-sm text-gray-500"><b className="text-gray-900">{d.totalClientes}</b> en las últimas 12 semanas</p>
      </div>
      <p className="mt-1 text-xs text-gray-500">Personas que nunca habían venido, por celular (o correo). No cuenta fichas repetidas ni familiares que comparten el mismo celular.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {d.canales.map((c) => (
          <span key={c} className="inline-flex items-center gap-1.5 rounded-full bg-gray-50 px-2.5 py-1 text-xs text-gray-700">
            <span className={`h-2 w-2 rounded-full ${COLOR[c]}`} />{c} <b>{d.total[c] || 0}</b>
          </span>
        ))}
      </div>
      <div className="mt-4 space-y-1.5">
        {d.semanas.map((s) => (
          <div key={s.lunes} className="flex items-center gap-2 text-xs">
            <span className="w-14 shrink-0 text-gray-500">{fechaCorta(s.lunes)}</span>
            <div className="flex h-4 flex-1 overflow-hidden rounded bg-gray-50">
              {d.canales.map((c) => (s[c] > 0 ? <div key={c} title={`${c}: ${s[c]}`} className={COLOR[c]} style={{ width: `${(s[c] / max) * 100}%` }} /> : null))}
            </div>
            <span className="w-6 shrink-0 text-right font-semibold text-gray-800">{s.total}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
