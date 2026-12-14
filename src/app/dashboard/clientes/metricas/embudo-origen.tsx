"use client";

import { useEffect, useState } from "react";
import type { FilaEmbudo } from "@/lib/embudo-origen";

const COLUMNAS: [keyof FilaEmbudo, string][] = [["visitas", "Visitas"], ["service", "Servicio"], ["datetime", "Día y hora"], ["details", "Datos"], ["confirmed", "Reservaron"], ["mapa", "Cómo llegar"], ["web", "Sitio web"]];

function Tabla({ filas }: { filas: FilaEmbudo[] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr className="text-gray-500"><th className="py-1 text-left font-medium">Origen</th>{COLUMNAS.map(([k, t]) => <th key={k} className="px-2 py-1 text-right font-medium">{t}</th>)}</tr></thead>
        <tbody>{filas.map((f) => (
          <tr key={f.nombre} className="border-t border-gray-100"><td className="py-1.5 font-medium text-gray-800">{f.nombre}</td>{COLUMNAS.map(([k]) => <td key={k} className="px-2 py-1.5 text-right text-gray-700">{f[k]}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function EmbudoPorOrigen() {
  const [d, setD] = useState<{ origenes: FilaEmbudo[]; variantes: FilaEmbudo[] } | null>(null);
  useEffect(() => { fetch("/api/clientes/embudo").then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, []);
  if (!d || !d.origenes.length) return null;
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 md:p-5">
      <h2 className="font-bold text-gray-900">Página de reservas: dónde se cae cada origen</h2>
      <p className="mt-1 text-xs text-gray-500">Visitas de los últimos 30 días. Cada columna cuenta las visitas que llegaron a ese paso o tocaron ese botón.</p>
      <Tabla filas={d.origenes} />
      {d.variantes.length > 0 && (<><h3 className="mt-4 text-sm font-semibold text-gray-900">Comparación de la primera pantalla (anuncios)</h3><Tabla filas={d.variantes} /></>)}
    </div>
  );
}
