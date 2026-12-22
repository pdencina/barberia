"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader, inputClass } from "@/components/ui/premium";
import { usePortal, type ConsultaA } from "@/components/asesoria/portal";
import { ETAPAS, fechaCorta, type Etapa } from "@/lib/asesoria/logica";

// Los negocios que han consultado, con la etapa en que va cada uno.
export default function ClientesPage() {
  const { datos } = usePortal();
  const [etapa, setEtapa] = useState<Etapa | "">("");
  if (!datos) return null;
  const negocios = new Map<string, { ultima: ConsultaA; consultas: number }>();
  for (const c of datos.consultas) { const n = negocios.get(c.tenant_id); if (n) n.consultas++; else negocios.set(c.tenant_id, { ultima: c, consultas: 1 }); }
  const filas = Array.from(negocios.entries()).map(([id, n]) => ({ id, ...n, lead: datos.seguimiento.find((s) => s.tenant_id === id), reuniones: datos.citas.filter((m) => m.tenant_id === id && m.status === "realizada").length }))
    .filter((f) => !etapa || (f.lead?.stage || "nuevo") === etapa);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Clientes" subtitle="Negocios que han pedido asesoría." actions={<select aria-label="Etapa" value={etapa} onChange={(e) => setEtapa(e.target.value as Etapa | "")} className={inputClass}><option value="">Todas las etapas</option>{(Object.keys(ETAPAS) as Etapa[]).map((k) => <option key={k} value={k}>{ETAPAS[k]}</option>)}</select>} />
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100 bg-white">
        {!filas.length && <li className="p-5 text-sm text-brand-gray">Aún no hay negocios aquí.</li>}
        {filas.map((f) => (
          <li key={f.id}><Link href={`/asesor?consulta=${f.ultima.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-brand-blue/[0.04]">
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-brand-dark">{f.ultima.tenant?.name}</span><span className="block text-sm text-brand-gray">{f.consultas} {f.consultas === 1 ? "consulta" : "consultas"}, {f.reuniones} {f.reuniones === 1 ? "reunión realizada" : "reuniones realizadas"}</span>{f.lead?.notes && <span className="block truncate text-sm text-brand-gray">{f.lead.notes}</span>}</span>
            <span className="text-right text-xs text-brand-gray"><span className="mb-1 block rounded-full bg-brand-light px-3 py-1 font-semibold text-brand-dark">{ETAPAS[f.lead?.stage || "nuevo"]}</span>{fechaCorta(f.ultima.last_message_at)}</span>
          </Link></li>
        ))}
      </ul>
    </div>
  );
}
