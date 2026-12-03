"use client";

import { useEffect, useState, useCallback } from "react";
import { formatCurrency } from "@/lib/utils";

type Pago = { id: string; monto: number; fecha: string; medio: string; tarjeta: string | null; cuenta: string; barberId: string | null; descripcion: string | null };
type Resp = {
  sinRegistrar: Pago[]; cuentas: { cuenta: string; ok: boolean; error?: string }[];
  pagosMp: number; totalMp: number; ignorados: number; faltaMigracion?: boolean;
  profesionales?: { id: string; name: string }[];
};

const MEDIO: Record<string, string> = { credit_card: "Crédito", debit_card: "Débito", prepaid_card: "Prepago", account_money: "Dinero en cuenta", bank_transfer: "Transferencia" };

// Tarjeta roja en Caja: pagos que llegaron a Mercado Pago y no tienen venta en re-booking.
// Solo aparece si hay algo que revisar (o si no se pudo leer alguna cuenta).
export function ConciliacionMp({ date, tenantId, onCambio }: { date: string; tenantId?: string | null; onCambio?: () => void }) {
  const [data, setData] = useState<Resp | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [barber, setBarber] = useState("");
  const [desc, setDesc] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`/api/caja/conciliacion?date=${date}${tenantId ? `&tenantId=${tenantId}` : ""}`, { cache: "no-store" });
      if (!r.ok) { setData(null); return; }
      setData(await r.json());
    } catch { setData(null); }
  }, [date, tenantId]);

  useEffect(() => { setData(null); cargar(); }, [cargar]);

  if (!data) return null;
  const fallidas = data.cuentas.filter((c) => !c.ok);
  if (data.sinRegistrar.length === 0 && fallidas.length === 0) return null;

  const accion = async (p: Pago, action: "registrar" | "ignorar") => {
    setEnviando(true); setError("");
    try {
      const r = await fetch("/api/caja/conciliacion", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, date, tenantId: tenantId || undefined, mpPaymentId: p.id, barberId: barber || p.barberId, descripcion: desc || undefined }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error || "No se pudo guardar"); return; }
      setAbierto(null); setBarber(""); setDesc("");
      await cargar();
      onCambio?.();
    } finally { setEnviando(false); }
  };

  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-4 space-y-3">
      {data.sinRegistrar.length > 0 && (
        <div>
          <p className="font-semibold text-red-700">
            {data.sinRegistrar.length === 1 ? "1 pago de Mercado Pago sin registrar" : `${data.sinRegistrar.length} pagos de Mercado Pago sin registrar`}
            {" · "}{formatCurrency(data.sinRegistrar.reduce((s, p) => s + p.monto, 0))}
          </p>
          <p className="text-sm text-red-600">Llegó la plata a Mercado Pago pero no hay venta en re-booking (por ejemplo, se cobró directo en la máquina).</p>
        </div>
      )}
      {data.faltaMigracion && <p className="text-xs text-red-600">Falta aplicar la migración 207.</p>}
      <div className="space-y-2">
        {data.sinRegistrar.map((p) => {
          const hora = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit" }).format(new Date(p.fecha));
          const open = abierto === p.id;
          return (
            <div key={p.id} className="rounded-xl bg-white border border-red-100 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">{formatCurrency(p.monto)} <span className="text-sm font-normal text-gray-500">· {hora} · {MEDIO[p.medio] || p.medio}{p.tarjeta ? ` ****${p.tarjeta}` : ""}</span></p>
                  <p className="text-xs text-gray-500">Cuenta: {p.cuenta}</p>
                </div>
                {!open && (
                  <button type="button" onClick={() => { setAbierto(p.id); setBarber(p.barberId || ""); setError(""); }}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium bg-red-600 text-white">Resolver</button>
                )}
              </div>
              {open && (
                <div className="mt-3 space-y-2">
                  <select value={barber} onChange={(e) => setBarber(e.target.value)} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm">
                    <option value="">¿Quién atendió?</option>
                    {(data.profesionales || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Qué se cobró (opcional, ej. Corte de cabello)"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
                  {error && <p className="text-xs text-red-600">{error}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={enviando || !barber} onClick={() => accion(p, "registrar")}
                      className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 text-white disabled:opacity-50">Registrar venta</button>
                    <button type="button" disabled={enviando} onClick={() => accion(p, "ignorar")}
                      className="px-3 py-1.5 rounded-lg text-sm font-medium bg-white border border-gray-200 text-gray-700">No es una venta</button>
                    <button type="button" onClick={() => setAbierto(null)} className="px-3 py-1.5 text-sm text-gray-500">Cancelar</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {fallidas.length > 0 && (
        <p className="text-xs text-red-600">No se pudo revisar: {fallidas.map((c) => `${c.cuenta} (${c.error})`).join(", ")}</p>
      )}
    </div>
  );
}
