"use client";
import { useState } from "react";
import { Play, Pause, SkipBack, SkipForward, ChevronDown } from "lucide-react";
import { useMusica, alternar, siguiente, anterior, elegir } from "@/lib/music-player";
import { BarraTiempo } from "@/components/layout/barra-tiempo";
import { PLAYLIST, musicaHabilitada } from "@/lib/music";

// Mini reproductor sobre el nombre del usuario (solo administradores, por ahora solo negocios Levels).
export function MiniReproductor({ tenantName, role }: { tenantName?: string | null; role: string }) {
  const { actual, sonando, orden, pos } = useMusica();
  const [verLista, setVerLista] = useState(true);
  if (!musicaHabilitada(tenantName) || !["admin", "super_admin"].includes(role) || PLAYLIST.length === 0 || !actual) return null;
  const b = "rounded-full border border-gray-200 dark:border-white/10 p-1.5 text-brand-dark hover:bg-gray-50 dark:hover:bg-white/5";
  return (
    <div className="px-2 pb-3">
      <p className="text-[11px] uppercase tracking-wide text-brand-gray">Música</p>
      <p className="mt-0.5 truncate text-sm font-medium text-brand-dark">{actual.titulo}</p>
      <BarraTiempo />
      <div className="mt-1 flex items-center gap-2">
        <button onClick={anterior} aria-label="Anterior" className={b}><SkipBack className="h-3.5 w-3.5" /></button>
        <button onClick={alternar} aria-label={sonando ? "Pausar" : "Reproducir"} className="rounded-full bg-black p-2 text-white">
          {sonando ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button onClick={siguiente} aria-label="Siguiente" className={b}><SkipForward className="h-3.5 w-3.5" /></button>
      </div>
      {orden.length > 1 && (
        <>
          <button onClick={() => setVerLista((v) => !v)} aria-expanded={verLista} className="mt-2 flex w-full items-center justify-between text-[11px] uppercase tracking-wide text-brand-gray">
            Siguientes canciones <ChevronDown className={`h-3.5 w-3.5 transition-transform ${verLista ? "rotate-180" : ""}`} />
          </button>
          {verLista && (
            <ul className="mt-1 max-h-28 overflow-y-auto">
              {/* Las que vienen, en orden, empezando por la próxima. */}
              {orden.slice(1).map((_, k) => {
                const i = (pos + 1 + k) % orden.length;
                return (
                  <li key={PLAYLIST[orden[i]].archivo}>
                    <button onClick={() => elegir(i)} className="w-full truncate rounded px-1.5 py-1 text-left text-xs text-brand-dark hover:bg-gray-50 dark:hover:bg-white/5">{PLAYLIST[orden[i]].titulo}</button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
