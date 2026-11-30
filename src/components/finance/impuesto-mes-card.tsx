"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/utils";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Ítem «Impuestos» del mes en Finanzas. Solo aparece si el negocio lo encendió en Configuración.
export function ImpuestoMesCard({ tenantId, mes }: { tenantId: string; mes: string }) {
  const [d, setD] = useState<{ nombre: string; resumen: { ventas: number; abonos: number; base: number; impuesto: number } | null } | null>(null);
  useEffect(() => {
    setD(null);
    let vivo = true;
    fetch(`/api/finanzas/impuesto?tenantId=${tenantId}&mes=${mes}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((x) => { if (vivo) setD(x); }).catch(() => {});
    return () => { vivo = false; };
  }, [tenantId, mes]);
  if (!d?.resumen) return null;
  const r = d.resumen;
  return (
    <div className="rounded-2xl border border-amber-200/70 bg-amber-50/60 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-brand-dark">Impuestos de {MESES[Number(mes.slice(5, 7)) - 1]} {mes.slice(0, 4)}</p>
        <p className="text-xl font-extrabold tabular-nums text-amber-700">{formatCurrency(r.impuesto)}</p>
      </div>
      <p className="mt-1 text-xs text-brand-gray">{d.nombre} sobre {formatCurrency(r.base)} (ventas {formatCurrency(r.ventas)} y abonos online {formatCurrency(r.abonos)}). Te queda {formatCurrency(r.ventas + r.abonos - r.impuesto)} antes de gastos.</p>
      <p className="mt-1 text-[11px] text-brand-gray">Estimado automático: no está anotado como egreso (no lo anotes dos veces). <Link href="/dashboard/configuracion" className="font-semibold text-brand-blue">Cambiar en Configuración</Link></p>
    </div>
  );
}
