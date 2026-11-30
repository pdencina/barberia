"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTenant } from "@/lib/tenant-context";
import { faltan, guiasDePantalla, type Guia } from "@/lib/guia-pasos";

const CERRADA = "rb-guia-cerrada:";
const recordada = (id: string) => { try { return localStorage.getItem(CERRADA + id) === "1"; } catch { return false; } };

// Arriba de las pantallas de configuración: el paso que sigue y los que faltan. Avanza sola apenas se guarda algo.
export function GuiaPasos() {
  const ruta = usePathname() || "";
  const { effectiveRole } = useAuth();
  const { tenant } = useTenant();
  const [guias, setGuias] = useState<Guia[]>([]);
  const [cerradas, setCerradas] = useState<Record<string, boolean>>({});
  const aplica = (effectiveRole === "admin" || effectiveRole === "super_admin") && !!tenant?.id
    && /^\/dashboard($|\/(terminal-pos|servicios|barberos|configuracion)(\/|$))/.test(ruta);

  const cargar = useCallback(() => {
    if (!aplica || document.hidden) return;
    fetch(`/api/configuracion/guia?tenantId=${tenant!.id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.guias) setGuias(d.guias); }).catch(() => {});
  }, [aplica, tenant]);

  useEffect(() => { setGuias([]); }, [tenant?.id]);
  useEffect(() => {
    cargar();
    window.addEventListener("focus", cargar);
    window.addEventListener("rb:pasos", cargar);
    return () => { window.removeEventListener("focus", cargar); window.removeEventListener("rb:pasos", cargar); };
  }, [cargar, ruta]);

  const visibles = aplica ? guiasDePantalla(ruta, guias) : [];
  // Mientras haya algo pendiente en pantalla se vuelve a mirar cada pocos segundos, así avanza apenas la persona guarda.
  useEffect(() => {
    if (!visibles.length) return;
    const t = setInterval(cargar, 12000);
    return () => clearInterval(t);
  }, [visibles.length, cargar]);

  if (!visibles.length) return null;
  return (
    <div className="space-y-3 px-3 pt-3 md:px-6 md:pt-6">
      {visibles.map((g) => {
        const pendientes = faltan(g), siguiente = pendientes[0];
        const hechos = g.pasos.length - pendientes.length;
        const cerrada = cerradas[g.id] ?? recordada(g.id);
        const alternar = () => { setCerradas((c) => ({ ...c, [g.id]: !cerrada })); try { localStorage.setItem(CERRADA + g.id, cerrada ? "0" : "1"); } catch { /* sin almacenamiento */ } };
        return (
          <section key={g.id} aria-label={g.titulo} className="max-w-3xl rounded-2xl border border-brand-blue/30 bg-white p-4 shadow-sm">
            <button type="button" onClick={alternar} aria-expanded={!cerrada} className="flex w-full items-center justify-between gap-3 text-left">
              <span className="min-w-0">
                <span className="block text-sm font-bold text-brand-dark">{g.titulo} · {hechos} de {g.pasos.length}</span>
                <span className="block text-xs text-brand-gray">Sigue: <b className="text-brand-blue">{siguiente.titulo}</b></span>
              </span>
              <ChevronDown className={`h-5 w-5 flex-shrink-0 text-brand-blue transition-transform ${cerrada ? "" : "rotate-180"}`} />
            </button>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full bg-brand-blue transition-all" style={{ width: `${(hechos / g.pasos.length) * 100}%` }} /></div>
            {!cerrada && (
              <ol className="mt-3 space-y-2">
                {g.pasos.map((p, i) => {
                  const ahora = p.id === siguiente.id;
                  return (
                    <li key={p.id} className={`flex gap-3 rounded-xl ${ahora ? "bg-brand-blue/5 p-3" : "px-3"}`}>
                      <span className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${p.hecho ? "bg-emerald-600 text-white" : ahora ? "bg-brand-blue text-white" : "border border-gray-300 text-brand-gray"}`}>{p.hecho ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${p.hecho ? "text-brand-gray line-through" : "font-semibold text-brand-dark"}`}>{p.titulo}</span>
                        {ahora && <span className="mt-0.5 block text-[13px] leading-relaxed text-brand-gray">{p.como}</span>}
                        {ahora && p.ruta && p.ruta !== ruta && <Link href={p.ruta} className="mt-2 inline-block rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-bold text-white">Ir a este paso →</Link>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
