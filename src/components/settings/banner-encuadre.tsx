"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { ajusteDeBanner, CENTRADO, estiloEncuadre, ZOOM_MAX, type AjusteBanner, type Encuadre } from "@/lib/banner-ajuste";
import { normalizarPorPantalla } from "@/lib/diseno-agenda";
import { useToast } from "@/components/ui/toast";

// Mover y acercar la portada antes de guardar. El recuadro tiene la misma proporción que en la página de reservas.
const MARCO = { movil: { ancho: 358, alto: 96 }, pc: { ancho: 864, alto: 128 } };

export function BannerEncuadre({ tenantId, titulo = "Ajustar la portada", className, onGuardado }: { tenantId: string; titulo?: string; className?: string; onGuardado?: () => void }) {
  const { showToast } = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [guardado, setGuardado] = useState<AjusteBanner | null>(null);
  const [borrador, setBorrador] = useState<AjusteBanner | null>(null);
  const [alto, setAlto] = useState({ movil: 100, pc: 100 }); // alto de portada elegido en «Diseño de agenda»
  const [cual, setCual] = useState<"movil" | "pc">("movil");
  const [guardando, setGuardando] = useState(false);
  const foto = useRef<HTMLImageElement>(null);
  const arrastre = useRef<{ px: number; py: number; e: Encuadre } | null>(null);

  useEffect(() => {
    let cancelado = false;
    setUrl(null); setBorrador(null);
    fetch(`/api/settings/booking-preferences?tenantId=${tenantId}`, { cache: "no-store" }).then((r) => r.json()).then((d) => {
      if (cancelado || !d?.banner_url) return;
      const a = ajusteDeBanner({ url: d.banner_url, ...d.banner_ajuste }, d.banner_url);
      setUrl(d.banner_url); setGuardado(a); setBorrador(a);
    }).catch(() => {});
    fetch(`/api/public/agenda-design?tenant=${tenantId}`).then((r) => r.json()).then((d) => {
      const n = normalizarPorPantalla(d);
      if (!cancelado) setAlto({ movil: n.movil.medidas.movil.banner, pc: n.pc.medidas.pc.banner });
    }).catch(() => {});
    return () => { cancelado = true; };
  }, [tenantId]);

  if (!url || !borrador || !guardado) return null;
  const e = borrador[cual];
  const cambios = JSON.stringify(borrador) !== JSON.stringify(guardado);
  const poner = (v: Partial<Encuadre>) => setBorrador((b) => (b ? { ...b, [cual]: { ...b[cual], ...v } } : b));
  const marco = { ancho: MARCO[cual].ancho, alto: (MARCO[cual].alto * alto[cual]) / 100 };
  const limitar = (n: number) => Math.min(100, Math.max(0, Math.round(n * 10) / 10));

  const mover = (ev: React.PointerEvent<HTMLDivElement>) => {
    const a = arrastre.current, img = foto.current;
    if (!a || !img?.naturalWidth) return;
    const w = ev.currentTarget.clientWidth, h = ev.currentTarget.clientHeight;
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * (a.e.zoom / 100);
    const sobraX = img.naturalWidth * s - w, sobraY = img.naturalHeight * s - h; // lo que queda fuera del recuadro
    poner({
      x: sobraX > 1 ? limitar(a.e.x - ((ev.clientX - a.px) / sobraX) * 100) : a.e.x,
      y: sobraY > 1 ? limitar(a.e.y - ((ev.clientY - a.py) / sobraY) * 100) : a.e.y,
    });
  };

  const guardar = async () => {
    setGuardando(true);
    const r = await fetch("/api/settings/banner", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId, ...borrador }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setGuardando(false);
    if (!r?.ok) { showToast(d?.error || "No se pudo guardar", "error"); return; }
    setGuardado(borrador);
    showToast("Portada guardada", "success");
    onGuardado?.();
  };

  return (
    <div className={`space-y-3 ${className || ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-brand-dark">{titulo}</p>
        <div className="flex gap-1.5">
          {([["movil", "Celular", Smartphone], ["pc", "PC", Monitor]] as const).map(([v, n, Icono]) => (
            <button key={v} type="button" aria-pressed={cual === v} onClick={() => setCual(v)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${cual === v ? "border-brand-blue bg-brand-blue/10 text-brand-blue" : "border-gray-200 text-brand-gray"}`}><Icono className="h-3.5 w-3.5" /> {n}</button>
          ))}
        </div>
      </div>
      <p className="text-xs text-brand-gray">Arrastra la foto para moverla. Se ajusta aparte en celular y en PC. No cambia nada hasta que aprietes Guardar.</p>
      <div className="relative mx-auto w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-gray-100 active:cursor-grabbing"
        style={{ maxWidth: marco.ancho, aspectRatio: `${marco.ancho} / ${marco.alto}` }}
        onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); arrastre.current = { px: ev.clientX, py: ev.clientY, e }; }}
        onPointerMove={mover} onPointerUp={() => { arrastre.current = null; }} onPointerCancel={() => { arrastre.current = null; }}>
        <img ref={foto} src={url} alt="Portada del negocio" draggable={false} className="pointer-events-none h-full w-full object-cover" style={estiloEncuadre(e)} />
      </div>
      <label className="block text-xs font-semibold text-brand-gray">
        <span className="flex justify-between"><span>Acercar</span><span className="tabular-nums text-brand-blue">{Math.round(e.zoom)}%</span></span>
        <input type="range" min={100} max={ZOOM_MAX} step={5} value={e.zoom} onChange={(ev) => poner({ zoom: Number(ev.target.value) })} className="mt-1 w-full accent-[hsl(var(--brand-blue))]" />
      </label>
      {/* Con el teclado o si cuesta arrastrar */}
      {([["x", "Mover a los lados"], ["y", "Mover arriba / abajo"]] as const).map(([k, n]) => (
        <label key={k} className="block text-xs font-semibold text-brand-gray">{n}
          <input type="range" min={0} max={100} step={1} value={e[k]} onChange={(ev) => poner({ [k]: Number(ev.target.value) })} className="mt-1 w-full accent-[hsl(var(--brand-blue))]" />
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={guardar} disabled={!cambios || guardando} className="rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">{guardando ? "Guardando…" : "Guardar portada"}</button>
        {cambios && <button type="button" onClick={() => setBorrador(guardado)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-brand-gray">Descartar</button>}
        <button type="button" onClick={() => poner(CENTRADO)} className="rounded-xl px-2 py-2.5 text-xs font-semibold text-brand-gray underline">Centrar</button>
      </div>
    </div>
  );
}
