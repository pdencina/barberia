"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/toast";

/** Aviso en la ficha cuando el cliente tiene inasistencias (solo con la política encendida). */
export function InasistenciasCliente({ clientId }: { clientId: string }) {
  const { showToast } = useToast();
  const [d, setD] = useState<{ activa: boolean; numero: number; bloqueado: boolean } | null>(null);
  useEffect(() => { fetch(`/api/clients/${clientId}/inasistencias`).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, [clientId]);
  if (!d?.activa || !d.numero) return null;
  const permitir = async () => {
    const r = await fetch(`/api/clients/${clientId}/inasistencias`, { method: "POST" });
    if (r.ok) { setD({ ...d, numero: 0, bloqueado: false }); showToast("Ya puede volver a reservar", "success"); } else showToast("No se pudo desbloquear", "error");
  };
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-sm ${d.bloqueado ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
      <span className="font-semibold">{d.bloqueado ? `No puede reservar en línea: ${d.numero} inasistencias` : "1 inasistencia: a la próxima se bloquean sus reservas en línea"}</span>
      {d.bloqueado && <button onClick={permitir} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold shadow-sm">Permitir reservar</button>}
    </div>
  );
}
