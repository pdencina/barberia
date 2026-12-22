"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { probarSonido, setSonidoActivo, setVolumenAviso, sonidoActivo, volumenAviso } from "@/lib/sonido-avisos";

// Silenciar el sonido de los avisos y subir o bajar su volumen. Se guarda en este dispositivo (PC, celular, tablet).
export function ControlSonido({ className = "" }: { className?: string }) {
  const [activo, setActivo] = useState(true);
  const [vol, setVol] = useState(90);
  useEffect(() => { setActivo(sonidoActivo()); setVol(Math.round(volumenAviso() * 100)); }, []);

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button type="button" aria-label={activo ? "Silenciar avisos" : "Activar sonido de avisos"} title={activo ? "Silenciar" : "Activar sonido"}
        onClick={() => { const n = !activo; setActivo(n); setSonidoActivo(n); if (n) probarSonido(); }}
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-brand-dark hover:bg-brand-light">
        {activo && vol > 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-brand-gray" />}
      </button>
      <input type="range" min={0} max={100} step={5} value={vol} disabled={!activo} aria-label="Volumen de los avisos"
        onChange={(e) => { const v = Number(e.target.value); setVol(v); setVolumenAviso(v); }}
        onPointerUp={() => probarSonido()} onKeyUp={() => probarSonido()}
        className="h-1.5 min-w-0 flex-1 accent-brand-blue disabled:opacity-40" />
      <span className="w-8 text-right text-[11px] text-brand-gray">{activo ? `${vol}%` : "off"}</span>
    </div>
  );
}
