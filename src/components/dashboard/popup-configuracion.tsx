"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Circle, X } from "lucide-react";
import { type PasoConfig } from "@/lib/configuracion-inicial";
import { mostrarVentana } from "@/lib/consejos";
import { guardarPreferencias, leerPreferencias } from "@/lib/consejos-preferencias";

// Ventana «Terminemos de configurar tu negocio»: sale UNA sola vez, en un negocio nuevo. Después la información queda en «Consejos».
export function PopupConfiguracion() {
  const [faltan, setFaltan] = useState<PasoConfig[] | null>(null);

  useEffect(() => {
    let vigente = true;
    (async () => {
      const pref = await leerPreferencias();
      if (pref.popupVisto) return;
      const j = await fetch("/api/configuracion/checklist").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const pend = ((j?.pasos as PasoConfig[]) || []).filter((p) => !p.manual && !p.hecho && (p.nivel === "esencial" || p.problema) && !pref.ocultos.includes(p.id));
      if (!vigente || !mostrarVentana({ vista: pref.popupVisto, creado: j?.creado, pendientes: pend.length })) return;
      setFaltan(pend);
      void guardarPreferencias({ ...pref, popupVisto: true }); // basta con haberla visto
    })();
    return () => { vigente = false; };
  }, []);

  if (!faltan) return null;
  const cerrar = () => setFaltan(null);
  const primero = faltan[0];

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="popup-config-titulo">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-brand-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="popup-config-titulo" className="text-lg font-bold text-brand-dark">Terminemos de configurar tu negocio</h2>
            <p className="mt-1 text-sm text-brand-gray">Te falta esto para que tus clientes puedan reservar sin problemas:</p>
          </div>
          <button onClick={cerrar} aria-label="Cerrar" className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
        </div>
        <ul className="mt-3 space-y-2">
          {faltan.slice(0, 4).map((p) => (
            <li key={p.id} className="rounded-xl border border-gray-100 p-3">
              <div className="flex items-start gap-2">
                {p.problema ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-gray-300" />}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-brand-dark">{p.titulo}</p>
                  <p className="text-xs text-brand-gray">{p.detalle}</p>
                  {p.ruta && <Link href={p.ruta} onClick={cerrar} className="mt-1 inline-block text-xs font-semibold text-brand-blue hover:underline">Hacerlo ahora →</Link>}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {faltan.length > 4 && <p className="mt-2 text-xs text-brand-gray">Y {faltan.length - 4} más en «Consejos», en tu Inicio.</p>}
        <div className="mt-4 flex gap-2">
          {primero.ruta && <Link href={primero.ruta} onClick={cerrar} className="flex-1 rounded-xl bg-brand-blue px-4 py-2.5 text-center text-sm font-semibold text-white">Empezar</Link>}
          <button onClick={cerrar} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-brand-gray">Ahora no</button>
        </div>
      </div>
    </div>
  );
}
