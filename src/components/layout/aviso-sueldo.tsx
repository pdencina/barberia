"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
type Aviso = { id: string; mesTrabajado: string; monto: number; cargado: boolean };

// Ventana que aparece al entrar cuando el sueldo ya fue pagado. Se muestra una vez por pago en cada dispositivo.
export function AvisoSueldo() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  useEffect(() => {
    fetch("/api/wallet/sueldo-aviso").then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d?.aviso) return;
      try { if (localStorage.getItem("sueldo-visto") === d.aviso.id) return; } catch { /* sin almacenamiento: se muestra */ }
      setAviso(d.aviso);
    }).catch(() => {});
  }, []);
  if (!aviso) return null;

  const cerrar = () => { try { localStorage.setItem("sueldo-visto", aviso.id); } catch {} setAviso(null); };
  const mes = MESES[Number(aviso.mesTrabajado.slice(5, 7)) - 1];
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="aviso-sueldo" className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
        <h2 id="aviso-sueldo" className="text-lg font-bold text-brand-dark">Tu sueldo de {mes} ya está disponible</h2>
        <p className="mt-3 text-3xl font-extrabold tabular-nums text-brand-dark">{formatCurrency(aviso.monto)}</p>
        <p className="mt-2 text-sm text-brand-gray">
          {aviso.cargado ? "Quedó cargado en Mi Billetera y en Mis gastos personales." : "Puedes verlo en Mi Billetera."}
        </p>
        <Link href={aviso.cargado ? "/dashboard/mi-billetera/personal" : "/dashboard/mi-billetera"} onClick={cerrar}
          className="mt-5 block rounded-2xl bg-brand-dark px-4 py-3 text-sm font-semibold text-white">Ver mi billetera</Link>
        <button onClick={cerrar} className="mt-2 w-full px-4 py-2 text-sm text-brand-gray">Cerrar</button>
      </div>
    </div>
  );
}
