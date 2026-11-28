"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, AlertTriangle, ChevronDown, Lightbulb } from "lucide-react";
import { type PasoConfig } from "@/lib/configuracion-inicial";
import { repartirConsejos, type PreferenciasConsejos } from "@/lib/consejos";
import { guardarPreferencias, leerPreferencias } from "@/lib/consejos-preferencias";

const KEY = "rb_checklist_manual";
const leer = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

// «Consejos»: botón discreto en el Inicio. Se abre solo si la persona lo necesita; cada consejo se puede descartar.
export function ChecklistInicial() {
  const [pasos, setPasos] = useState<PasoConfig[] | null>(null);
  const [manuales, setManuales] = useState<string[]>([]);
  const [pref, setPref] = useState<PreferenciasConsejos>({ popupVisto: false, ocultos: [] });
  const [panel, setPanel] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [verDescartados, setVerDescartados] = useState(false);

  useEffect(() => {
    try { setManuales(JSON.parse(leer(KEY) || "[]")); } catch { /* vacio */ }
    leerPreferencias().then(setPref);
    fetch("/api/configuracion/checklist").then((r) => (r.ok ? r.json() : null)).then((j) => j?.pasos && setPasos(j.pasos)).catch(() => {});
  }, []);

  if (!pasos) return null;
  const { activos, descartados } = repartirConsejos(pasos, manuales, pref.ocultos);
  if (!activos.length && !descartados.length) return null;

  const marcar = (id: string) => {
    const n = manuales.includes(id) ? manuales.filter((x) => x !== id) : [...manuales, id];
    setManuales(n); guardar(KEY, JSON.stringify(n));
  };
  const descartar = (id: string, si: boolean) => {
    // La ventana también queda como vista: quien ya revisa sus consejos no la necesita.
    const n = { popupVisto: true, ocultos: si ? [...pref.ocultos, id] : pref.ocultos.filter((x) => x !== id) };
    setPref(n); void guardarPreferencias(n);
  };

  return (
    <div className="mb-4">
      <button type="button" onClick={() => setPanel((x) => !x)} aria-expanded={panel} className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-brand-dark shadow-sm">
        <Lightbulb className="h-4 w-4 text-amber-500" /> Consejos
        {activos.length > 0 && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-brand-gray">{activos.length}</span>}
        <ChevronDown className={`h-4 w-4 text-gray-400 transition ${panel ? "rotate-180" : ""}`} />
      </button>
      {panel && (
        <div className="mt-2 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          {!activos.length && <p className="text-sm text-brand-gray">No tienes consejos pendientes.</p>}
          <ul className="divide-y divide-gray-100">
            {activos.map((p) => (
              <li key={p.id} className="py-2">
                <div className="flex items-center gap-2">
                  {p.manual ? <button type="button" onClick={() => marcar(p.id)} aria-label="Marcar como hecho" className="shrink-0"><Circle className="h-5 w-5 text-gray-300" /></button>
                    : p.problema ? <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500" /> : <CheckCircle2 className="h-5 w-5 shrink-0 text-gray-300" />}
                  <button type="button" onClick={() => setAbierto(abierto === p.id ? null : p.id)} aria-expanded={abierto === p.id} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                    <span className="text-sm font-medium text-brand-dark">{p.titulo}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition ${abierto === p.id ? "rotate-180" : ""}`} />
                  </button>
                </div>
                {abierto === p.id && (
                  <div className="ml-7 mt-2 space-y-1.5 text-sm">
                    <p className={p.problema ? "text-amber-700" : "text-brand-gray"}>{p.detalle}</p>
                    <p className="rounded-lg bg-gray-50 p-2 text-brand-gray"><b>Lo que más se olvida:</b> {p.consejo}</p>
                    <div className="flex flex-wrap items-center gap-4">
                      {p.ruta && <Link href={p.ruta} className="font-medium text-brand-blue hover:underline">Ir a configurarlo →</Link>}
                      <button type="button" onClick={() => descartar(p.id, true)} className="text-brand-gray hover:underline">No me interesa</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {descartados.length > 0 && (
            <div className="mt-2 border-t border-gray-100 pt-2">
              <button type="button" onClick={() => setVerDescartados((x) => !x)} aria-expanded={verDescartados} className="text-xs font-semibold text-brand-gray hover:underline">Descartados ({descartados.length})</button>
              {verDescartados && descartados.map((p) => (
                <p key={p.id} className="mt-1 flex items-center justify-between gap-3 text-sm text-brand-gray"><span className="min-w-0">{p.titulo}</span><button type="button" onClick={() => descartar(p.id, false)} className="shrink-0 text-xs font-semibold text-brand-blue hover:underline">Volver a mostrar</button></p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
