"use client";
import { Play, Pause, SkipBack, SkipForward } from "lucide-react";
import { useMusica, alternar, siguiente, anterior } from "@/lib/music-player";
import { PLAYLIST, musicaHabilitada } from "@/lib/music";

// Mini reproductor sobre el nombre del usuario (solo administradores, por ahora solo negocios Levels).
export function MiniReproductor({ tenantName, role }: { tenantName?: string | null; role: string }) {
  const { actual, sonando } = useMusica();
  if (!musicaHabilitada(tenantName) || !["admin", "super_admin"].includes(role) || PLAYLIST.length === 0 || !actual) return null;
  const b = "rounded-full border border-gray-200 dark:border-white/10 p-1.5 text-brand-dark hover:bg-gray-50 dark:hover:bg-white/5";
  return (
    <div className="px-2 pb-3">
      <p className="text-[11px] uppercase tracking-wide text-brand-gray">Música</p>
      <p className="mt-0.5 truncate text-sm font-medium text-brand-dark">{actual.titulo}</p>
      <div className="mt-2 flex items-center gap-2">
        <button onClick={anterior} aria-label="Anterior" className={b}><SkipBack className="h-3.5 w-3.5" /></button>
        <button onClick={alternar} aria-label={sonando ? "Pausar" : "Reproducir"} className="rounded-full bg-black p-2 text-white">
          {sonando ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button onClick={siguiente} aria-label="Siguiente" className={b}><SkipForward className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}
