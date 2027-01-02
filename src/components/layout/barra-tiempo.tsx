"use client";
import { useEffect } from "react";
import { useMusica, preparar, irA } from "@/lib/music-player";

const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Barra de tiempo del tema: se puede tocar o arrastrar para adelantar y retroceder.
export function BarraTiempo() {
  const { tiempo, duracion } = useMusica();
  useEffect(() => { preparar(); }, []);
  return (
    <div className="mt-2">
      <input type="range" min={0} max={duracion || 1} step={0.1} value={Math.min(tiempo, duracion || 1)} disabled={!duracion}
        onChange={(e) => irA(Number(e.target.value))} aria-label="Avance de la canción" aria-valuetext={`${reloj(tiempo)} de ${reloj(duracion)}`}
        className="h-4 w-full cursor-pointer accent-black dark:accent-white disabled:cursor-default" />
      <div className="flex justify-between text-[11px] tabular-nums text-brand-gray">
        <span>{reloj(tiempo)}</span>
        <span>{duracion ? reloj(duracion) : "–:––"}</span>
      </div>
    </div>
  );
}
