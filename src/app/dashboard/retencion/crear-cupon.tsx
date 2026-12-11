"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { couponToDb, type CouponKind } from "@/lib/coupon";
import { inputClass } from "@/components/ui/premium";

// Crear un cupón sin salir de la campaña. Usa la misma ruta que la pantalla de Cupones (mismo plan y mismas reglas).
export function CrearCuponRapido({ tenantId, onCreado, showToast }: { tenantId?: string; onCreado: (c: any) => void; showToast: (m: string, t?: "success" | "error" | "info") => void }) {
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [f, setF] = useState({ code: "", type: "percentage" as CouponKind, value: "", description: "", valid_until: "", max_uses: "" });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const crear = async () => {
    const code = f.code.trim().toUpperCase().replace(/\s+/g, "-");
    if (code.length < 3) { showToast("Escribe un nombre para el cupón (mínimo 3 letras)", "error"); return; }
    if (f.type !== "none") {
      const v = Number(f.value);
      if (!(v > 0) || (f.type === "percentage" && v > 100)) { showToast(f.type === "percentage" ? "El porcentaje debe estar entre 1 y 100" : "Escribe el monto del descuento", "error"); return; }
    }
    if (f.type === "none" && !f.description.trim()) { showToast("Un cupón sin monto necesita un texto, por ejemplo «Cejas gratis»", "error"); return; }
    setGuardando(true);
    try {
      const db = couponToDb(f.type, f.value);
      const res = await fetch("/api/cupones", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, code, description: f.description.trim() || null, discountType: db.discount_type, discountValue: db.discount_value, maxUses: parseInt(f.max_uses) || null, validUntil: f.valid_until || null }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d?.code) {
        showToast(/duplicate|unique/i.test(String(d?.error)) ? `Ya existe un cupón llamado ${code}` : d?.error || "No se pudo crear el cupón", "error");
        return;
      }
      showToast(`Cupón ${d.code} creado y elegido`, "success");
      setF({ code: "", type: "percentage", value: "", description: "", valid_until: "", max_uses: "" });
      setAbierto(false);
      onCreado(d);
    } catch {
      showToast("No se pudo crear el cupón", "error");
    } finally {
      setGuardando(false);
    }
  };

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline">
        <Plus className="h-3.5 w-3.5" strokeWidth={2.5} /> Crear un cupón nuevo
      </button>
    );
  }
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-brand-blue/30 bg-brand-blue/5 p-3 md:max-w-md">
      <p className="text-sm font-bold text-brand-dark">Cupón nuevo</p>
      <label className="block"><span className="mb-1 block text-xs font-semibold text-brand-gray">Nombre del cupón</span>
        <input value={f.code} maxLength={30} onChange={(e) => set("code", e.target.value)} placeholder="Ej: NAVIDAD20" className={inputClass} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="mb-1 block text-xs font-semibold text-brand-gray">Tipo</span>
          <select value={f.type} onChange={(e) => set("type", e.target.value)} className={inputClass}>
            <option value="percentage">% de descuento</option>
            <option value="fixed_amount">$ de descuento</option>
            <option value="none">Sin monto (solo un texto)</option>
          </select></label>
        {f.type !== "none" && (
          <label className="block"><span className="mb-1 block text-xs font-semibold text-brand-gray">{f.type === "percentage" ? "Porcentaje" : "Monto en $"}</span>
            <input type="number" min={1} max={f.type === "percentage" ? 100 : undefined} value={f.value} onChange={(e) => set("value", e.target.value)} placeholder={f.type === "percentage" ? "20" : "3000"} className={inputClass} /></label>
        )}
      </div>
      <label className="block"><span className="mb-1 block text-xs font-semibold text-brand-gray">Texto del cupón {f.type === "none" ? "" : "(opcional)"}</span>
        <input value={f.description} maxLength={120} onChange={(e) => set("description", e.target.value)} placeholder={f.type === "none" ? "Ej: Cejas gratis, muestra este cupón en recepción" : "Ej: 20% de descuento hasta el lunes"} className={inputClass} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="mb-1 block text-xs font-semibold text-brand-gray">Vence (opcional)</span>
          <input type="date" value={f.valid_until} onChange={(e) => set("valid_until", e.target.value)} className={inputClass} /></label>
        <label className="block"><span className="mb-1 block text-xs font-semibold text-brand-gray">Máx. usos (opcional)</span>
          <input type="number" min={1} value={f.max_uses} onChange={(e) => set("max_uses", e.target.value)} placeholder="Sin límite" className={inputClass} /></label>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={crear} disabled={guardando} className="rounded-full bg-brand-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{guardando ? "Creando…" : "Crear y usar en esta campaña"}</button>
        <button type="button" onClick={() => setAbierto(false)} className="rounded-full px-3 py-2 text-sm text-brand-gray hover:bg-white">Cancelar</button>
      </div>
    </div>
  );
}
