"use client";

import { useEffect, useRef } from "react";
import { animarAnoNuevo } from "@/lib/fiesta-canvas";

// «Año Nuevo» de la página de reservas, con el color de cada negocio: brillo en los bordes, confeti, fuegos y, al fondo, varios «2027» chicos con adornos.

const linea = { fill: "none", stroke: "currentColor", strokeWidth: 4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const DIBUJOS: Record<string, React.ReactNode> = {
  fuego: <g {...linea}>{[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((g, i) => <path key={g} transform={`rotate(${g} 40 40)`} d={i % 2 ? "M40 24v-8" : "M40 26V6"} />)}</g>,
  estrella: <path fill="currentColor" d="M40 6l9.5 22 23.9 2.2-18 15.9 5.3 23.4L40 57.2 19.3 69.5l5.3-23.4-18-15.9L30.5 28Z" />,
  destello: <path fill="currentColor" d="M40 4c4 24 12 32 36 36-24 4-32 12-36 36-4-24-12-32-36-36 24-4 32-12 36-36Z" />,
  copas: <g {...linea}><path d="M14 16l20-5 4 16c2 10-4 17-11 19s-16-1-18-11Z" /><path d="M27 46l6 24M23 73l21-6" /><path d="M66 16l-20-5-4 16c-2 10 4 17 11 19s16-1 18-11Z" /><path d="M53 46l-6 24M57 73l-21-6" /></g>,
  reloj: <g {...linea}><circle cx="40" cy="42" r="30" /><path d="M40 42V20M40 42l-2-18M34 6h12" /></g>,
  serpentina: <path {...linea} d="M8 66c14 6 22-6 14-14s2-22 16-14 24-2 16-14 6-16 18-12" />,
};
// [qué, izquierda %, arriba %, tamaño px]: sobre todo en los costados, para no tapar la agenda.
const ADORNOS: [string, number, number, number][] = [
  ["2027", 5, 10, 34], ["fuego", 16, 4, 60], ["2027", 82, 7, 30], ["copas", 92, 18, 52], ["estrella", 12, 24, 22], ["2027", 17, 38, 24],
  ["destello", 79, 30, 30], ["2027", 90, 44, 36], ["reloj", 4, 46, 46], ["serpentina", 84, 58, 54], ["2027", 7, 66, 28], ["fuego", 93, 70, 66],
  ["copas", 15, 80, 50], ["2027", 77, 82, 30], ["estrella", 88, 92, 24], ["destello", 5, 90, 26], ["2027", 36, 93, 24], ["serpentina", 60, 94, 44],
  ["destello", 27, 14, 18], ["fuego", 70, 14, 38], ["estrella", 72, 70, 18], ["2027", 47, 2, 20],
];
export function FiestaAnoNuevo({ opacidad, movimiento, contenido }: { opacidad: number; movimiento: boolean; contenido: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = cv.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const quieto = !movimiento || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // Nítido en pantallas retina. Al cambiar el tamaño (girar el teléfono, barra del navegador) solo se ajusta el lienzo: la animación sigue.
    const ajustar = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (c.width === w && c.height === h) return;
      c.width = w; c.height = h; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    ajustar();
    const vigia = new ResizeObserver(ajustar);
    vigia.observe(c);
    // Confeti y fuegos con el color del negocio. Ese color llega después de cargar la página: la lista se actualiza sola.
    const tonos = ["", "", ""];
    const pintar = () => {
      const color = (getComputedStyle(raiz.current!).color.match(/\d+/g) || ["148", "163", "184"]).slice(0, 3).join(",");
      // En fondo claro el blanco no se ve: el tercer tono va gris.
      tonos.splice(0, 3, color, color, document.documentElement.classList.contains("dark") ? "255,255,255" : "130,130,145");
    };
    pintar();
    const colores = new MutationObserver(pintar);
    colores.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    const parar = quieto ? () => {} : animarAnoNuevo(c, ctx, c.clientWidth < 640 ? 28 : 45, tonos);
    return () => { parar(); vigia.disconnect(); colores.disconnect(); };
  }, [movimiento]);
  const f = opacidad / 55; // 55 % = como viene la época
  return (
    <div ref={raiz} aria-hidden="true" className={`pointer-events-none inset-0 overflow-hidden ${contenido ? "absolute" : "fixed -z-10"}`} style={{ color: "hsl(var(--brand-blue))", boxShadow: "inset 0 0 160px hsl(var(--brand-blue) / 0.16)" }}>
      <style>{`@keyframes rb-an{50%{transform:translate3d(0,-12px,0) rotate(var(--g))}}.rb-an{transform:rotate(calc(var(--g) * -1));animation:rb-an 9s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.rb-an{animation:none}}@media (max-width:640px){.rb-an-grande{display:none}}`}</style>
      {ADORNOS.map(([tipo, x, y, t], i) => (
        <span key={i} className={`rb-an absolute select-none font-black leading-none tracking-tight ${i % 3 === 2 ? "rb-an-grande" : ""}`}
          style={{ left: `${x}%`, top: `${y}%`, opacity: Math.min(0.5, (tipo === "2027" ? 0.2 : 0.3) * f), animationDelay: `-${(i * 7) % 9}s`, animationPlayState: movimiento ? "running" : "paused", ["--g" as any]: `${(i % 2 ? 1 : -1) * (5 + (i % 4) * 3)}deg` }}>
          {tipo === "2027" ? <span style={{ fontSize: contenido ? t * 0.6 : t }}>2027</span>
            : <svg viewBox="0 0 80 80" width={contenido ? t * 0.6 : t} height={contenido ? t * 0.6 : t}>{DIBUJOS[tipo]}</svg>}
        </span>
      ))}
      <canvas ref={cv} className="absolute inset-0 h-full w-full" style={{ opacity: Math.min(1, 0.8 * f) }} />
    </div>
  );
}
