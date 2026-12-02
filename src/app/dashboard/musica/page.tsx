"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, SkipBack, SkipForward, Shuffle } from "lucide-react";
import { useTenant } from "@/lib/tenant-context";
import { PLAYLIST, musicaHabilitada } from "@/lib/music";

export default function MusicaPage() {
  const { tenant } = useTenant();
  const audio = useRef<HTMLAudioElement>(null);
  const [orden, setOrden] = useState<number[]>(() => PLAYLIST.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [sonando, setSonando] = useState(false);

  const actual = PLAYLIST[orden[pos]];

  useEffect(() => {
    const a = audio.current;
    if (!a || !actual) return;
    a.src = actual.archivo;
    if (sonando) a.play().catch(() => setSonando(false));
  }, [pos, orden]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tenant && !musicaHabilitada(tenant.name)) {
    return <div className="p-6 text-sm text-gray-500">Esta sección aún no está disponible para tu negocio.</div>;
  }

  const alternar = () => {
    const a = audio.current;
    if (!a || !actual) return;
    if (sonando) { a.pause(); setSonando(false); }
    else { if (!a.src) a.src = actual.archivo; a.play().then(() => setSonando(true)).catch(() => {}); }
  };
  const siguiente = () => setPos((p) => (p + 1) % orden.length);
  const anterior = () => setPos((p) => (p - 1 + orden.length) % orden.length);
  const mezclar = () => {
    const o = [...orden].sort(() => Math.random() - 0.5);
    setOrden(o); setPos(0);
  };

  return (
    <div className="mx-auto max-w-xl p-4 sm:p-6">
      <h1 className="text-xl font-semibold">Música</h1>
      <p className="mt-1 text-sm text-gray-500">Playlist re-booking tech: deep y tech house instrumental para el local.</p>

      {PLAYLIST.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-gray-500">
          Aún no hay temas cargados.
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-xl border p-5">
            <p className="text-xs uppercase tracking-wide text-gray-500">{sonando ? "Sonando" : "En pausa"}</p>
            <p className="mt-1 text-lg font-medium">{actual?.titulo}</p>
            <div className="mt-4 flex items-center gap-3">
              <button onClick={anterior} aria-label="Anterior" className="rounded-full border p-2"><SkipBack size={18} /></button>
              <button onClick={alternar} aria-label={sonando ? "Pausar" : "Reproducir"} className="rounded-full bg-black p-3 text-white">
                {sonando ? <Pause size={20} /> : <Play size={20} />}
              </button>
              <button onClick={siguiente} aria-label="Siguiente" className="rounded-full border p-2"><SkipForward size={18} /></button>
              <button onClick={mezclar} aria-label="Mezclar" className="ml-auto rounded-full border p-2"><Shuffle size={18} /></button>
            </div>
            <audio ref={audio} onEnded={siguiente} onPlay={() => setSonando(true)} onPause={() => setSonando(false)} />
          </div>
          <ol className="mt-4 divide-y rounded-xl border text-sm">
            {orden.map((idx, i) => (
              <li key={PLAYLIST[idx].archivo}>
                <button onClick={() => { setPos(i); setSonando(true); }} className={`flex w-full gap-3 px-4 py-2.5 text-left ${i === pos ? "font-medium" : "text-gray-600"}`}>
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
