"use client";

import { useEffect, useState } from "react";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";

export function InasistenciasCard() {
  const { tenant } = useTenant();
  const { showToast } = useToast();
  const [d, setD] = useState<{ activa: boolean; avisos?: number; falta?: string } | null>(null);
  const url = `/api/settings/inasistencias${tenant?.id ? `?tenantId=${tenant.id}` : ""}`;
  useEffect(() => { fetch(url).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, [url]);
  if (!d) return null;
  const cambiar = async (activa: boolean) => {
    const r = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activa }) });
    if (r.ok) setD({ ...d, activa }); else showToast((await r.json().catch(() => ({}))).error || "No se pudo guardar", "error");
  };
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4">
      <label className="flex items-start justify-between gap-3">
        <span>
          <span className="block text-sm font-bold text-brand-dark">Inasistencias: avisar y bloquear si repite</span>
          <span className="mt-1 block text-xs text-brand-gray">Al marcar «No asistió», el cliente recibe un WhatsApp. A la segunda vez no puede reservar en línea hasta que lo permitas en su ficha.</span>
          {d.activa && <span className="mt-1 block text-xs font-semibold text-brand-gray">Avisos enviados: {d.avisos ?? 0}</span>}
          {d.falta && <span className="mt-1 block text-xs text-red-600">{d.falta}</span>}
        </span>
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={d.activa} disabled={!!d.falta} onChange={(e) => cambiar(e.target.checked)} />
      </label>
    </div>
  );
}
