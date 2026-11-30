"use client";

import { useEffect, useState } from "react";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { todayInChile } from "@/lib/utils";

// Configuración del impuesto automático: tipo, porcentaje por año, efectivo y desglose en la boleta del cliente.
export function ImpuestoAutoCard() {
  const { tenant } = useTenant();
  const { showToast } = useToast();
  const anio = Number(todayInChile().slice(0, 4));
  const anios = [String(anio), String(anio + 1)];
  const [c, setC] = useState<{ enabled: boolean; kind: "retencion" | "iva"; rates: Record<string, number>; cash: boolean; receipt: boolean } | null>(null);
  const [txt, setTxt] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!tenant?.id) return;
    setC(null);
    fetch(`/api/finanzas/impuesto?tenantId=${tenant.id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d?.config) return;
      setC(d.config);
      setTxt(Object.fromEntries(Object.entries(d.config.rates as Record<string, number>).map(([a, v]) => [a, String(v).replace(".", ",")])));
    }).catch(() => {});
  }, [tenant?.id]);

  if (!tenant?.id || !c) return null;

  const guardar = async () => {
    setGuardando(true);
    try {
      const rates = Object.fromEntries(Object.entries(txt).map(([a, v]) => [a, Number(v.replace(",", ".")) || 0]));
      const res = await fetch("/api/finanzas/impuesto", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId: tenant.id, config: { ...c, rates } }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { showToast(d?.error || "No pude guardar", "error"); return; }
      setC(d.config); showToast("Impuesto guardado", "success");
    } finally { setGuardando(false); }
  };

  const casilla = (k: "enabled" | "cash" | "receipt", titulo: string, ayuda: string) => (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.checked })} className="mt-0.5 h-4 w-4 accent-brand-blue" />
      <span><span className="block text-sm font-medium text-brand-dark">{titulo}</span><span className="block text-xs text-brand-gray">{ayuda}</span></span>
    </label>
  );

  return (
    <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 dark:border-white/10 dark:bg-brand-white md:p-5">
      <div>
        <h3 className="font-bold text-brand-dark">Impuesto automático</h3>
        <p className="text-xs text-brand-gray">Calcula el impuesto de cada venta y abono y lo suma en «Impuestos» del mes. Es informativo: no cambia precios, cobros ni la caja.</p>
      </div>
      {casilla("enabled", "Calcular el impuesto automáticamente", "Se ve en Finanzas y, si atiendes tú sola o solo, en Mi Billetera.")}
      {c.enabled && (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-brand-gray">Tipo de impuesto</label>
            <select value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value as "retencion" | "iva" })} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark">
              <option value="retencion">Retención de boleta de honorarios</option>
              <option value="iva">IVA (incluido en el precio)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {anios.map((a) => (
              <div key={a}>
                <label className="mb-1 block text-xs font-medium text-brand-gray">Porcentaje {a}</label>
                <input inputMode="decimal" value={txt[a] || ""} onChange={(e) => setTxt({ ...txt, [a]: e.target.value.replace(/[^\d.,]/g, "") })} placeholder={c.kind === "iva" ? "19" : "15,25"} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark" />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-brand-gray">Cada venta usa el porcentaje de su año. Si un año queda vacío, se usa el anterior.</p>
          {casilla("cash", "Aplicarlo también a los pagos en efectivo", "Desmárcalo si el efectivo no se declara.")}
          {casilla("receipt", "Mostrar el desglose en la boleta del cliente", "Valor del servicio y el porcentaje de la retención o del IVA, en el correo de la boleta.")}
        </div>
      )}
      <button type="button" onClick={guardar} disabled={guardando} className="rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{guardando ? "Guardando…" : "Guardar impuesto"}</button>
    </div>
  );
}
