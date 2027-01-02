"use client";

import { Play, Pause, SkipBack, SkipForward, Shuffle } from "lucide-react";
import { useTenant } from "@/lib/tenant-context";
import { PLAYLIST, musicaHabilitada } from "@/lib/music";
import { useMusica, alternar, siguiente, anterior, mezclar, elegir } from "@/lib/music-player";
import { BarraTiempo } from "@/components/layout/barra-tiempo";

export default function MusicaPage() {
  const { tenant } = useTenant();
  const { orden, pos, sonando, actual } = useMusica();

  if (tenant && !musicaHabilitada(tenant.name)) {
    return <div className="p-6 text-sm text-gray-500">Esta sección aún no está disponible para tu negocio.</div>;
  }

  return (
    <div className="mx-auto max-w-xl p-4 sm:p-6">
      <h1 className="text-xl font-semibold">Música</h1>
      <p className="mt-1 text-sm text-gray-500">Playlist re-booking tech: deep y tech house instrumental para el local. También la controlas desde el menú lateral.</p>

      {PLAYLIST.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-gray-500">Aún no hay temas cargados.</div>
      ) : (
        <>
          <div className="mt-6 rounded-xl border p-5">
            <p className="text-xs uppercase tracking-wide text-gray-500">{sonando ? "Sonando" : "En pausa"}</p>
            <p className="mt-1 text-lg font-medium">{actual?.titulo}</p>
            <BarraTiempo />
            <div className="mt-3 flex items-center gap-3">
              <button onClick={anterior} aria-label="Anterior" className="rounded-full border p-2"><SkipBack size={18} /></button>
              <button onClick={alternar} aria-label={sonando ? "Pausar" : "Reproducir"} className="rounded-full bg-black p-3 text-white">
                {sonando ? <Pause size={20} /> : <Play size={20} />}
              </button>
              <button onClick={siguiente} aria-label="Siguiente" className="rounded-full border p-2"><SkipForward size={18} /></button>
              <button onClick={mezclar} aria-label="Mezclar" className="ml-auto rounded-full border p-2"><Shuffle size={18} /></button>
            </div>
          </div>
          <ol className="mt-4 divide-y rounded-xl border text-sm">
            {orden.map((idx, i) => (
              <li key={PLAYLIST[idx].archivo}>
                <button onClick={() => elegir(i)} className={`flex w-full gap-3 px-4 py-2.5 text-left ${i === pos ? "font-medium" : "text-gray-600"}`}>
                  <span className="w-5 text-gray-400">{i + 1}</span>{PLAYLIST[idx].titulo}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
