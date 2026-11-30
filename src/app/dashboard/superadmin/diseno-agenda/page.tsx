"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { FormasFlotantes } from "@/components/booking/formas-flotantes";
import { normalizarDiseno, temaPorId, TEMAS, OPACIDAD_MIN, OPACIDAD_MAX, type DisenoAgenda } from "@/lib/diseno-agenda";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";

// Super admin: elige la decoración de fondo de la página de reservas de todos los negocios.
export default function DisenoAgendaPage() {
  const { showToast } = useToast();
  const [publicado, setPublicado] = useState<DisenoAgenda | null>(null);
  const [borrador, setBorrador] = useState<DisenoAgenda | null>(null);
  const [oscuro, setOscuro] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/public/agenda-design", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((d) => { const v = normalizarDiseno(d); setPublicado(v); setBorrador(v); });
  }, []);

  if (!borrador || !publicado) return <div className="flex justify-center py-16"><Spinner /></div>;
  const cambios = JSON.stringify(borrador) !== JSON.stringify(publicado);

  const publicar = async () => {
    setGuardando(true);
    const r = await fetch("/api/superadmin/diseno-agenda", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(borrador) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setGuardando(false);
    if (!r?.ok) { showToast(d?.error || "No se pudo publicar", "error"); return; }
    setPublicado(d); setBorrador(d);
    showToast("Publicado en las agendas de todos los negocios", "success");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-brand-dark">Diseño de agenda</h1>
        <p className="mt-1 text-sm text-brand-gray">La decoración de fondo de la página de reservas, para <b>todos los negocios</b>. Publicado ahora: <b>{temaPorId(publicado.tema).nombre}</b>.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {TEMAS.map((t) => {
          const activo = borrador.tema === t.id;
          return (
            <button key={t.id} type="button" aria-pressed={activo}
              onClick={() => setBorrador(t.id === publicado.tema ? publicado : { ...borrador, tema: t.id, opacidad: t.opacidad })}
              className={`rounded-2xl border p-3 text-left transition ${activo ? "border-brand-blue bg-brand-blue/10" : "border-gray-200 bg-white hover:border-brand-blue/50"}`}>
              <span className="flex items-center justify-between gap-2 text-sm font-bold text-brand-dark">{t.nombre}{activo && <Check className="h-4 w-4 flex-shrink-0 text-brand-blue" />}</span>
              <span className="mt-1 block text-[11px] leading-snug text-brand-gray">{t.epoca}</span>
              {publicado.tema === t.id && <span className="mt-1.5 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Publicado</span>}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4">
        <label className="block text-sm font-semibold text-brand-dark">
          <span className="flex justify-between gap-3"><span>Opacidad de los elementos</span><span className="tabular-nums text-brand-blue">{borrador.opacidad}%</span></span>
          <input type="range" min={OPACIDAD_MIN} max={OPACIDAD_MAX} step={5} value={borrador.opacidad} onChange={(e) => setBorrador({ ...borrador, opacidad: Number(e.target.value) })} className="mt-2 w-full accent-[hsl(var(--brand-blue))]" />
        </label>
        <label className="flex items-center gap-2 text-sm text-brand-dark"><input type="checkbox" checked={borrador.movimiento} onChange={(e) => setBorrador({ ...borrador, movimiento: e.target.checked })} /> Elementos en movimiento</label>

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-brand-dark">Vista previa</p>
          <button type="button" onClick={() => setOscuro(!oscuro)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-gray">{oscuro ? "Ver con fondo claro" : "Ver con fondo oscuro"}</button>
        </div>
        <div className="relative h-80 overflow-hidden rounded-xl border border-gray-200" style={{ background: oscuro ? "#111112" : "#F6F7F9" }}>
          <FormasFlotantes diseno={borrador} contenido />
          <div className={`absolute inset-x-[28%] top-1/2 -translate-y-1/2 rounded-xl border p-4 text-center text-sm font-semibold ${oscuro ? "border-white/15 text-white/80" : "border-black/10 text-black/70"}`}>Aquí va la agenda</div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={publicar} disabled={!cambios || guardando} className="rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">{guardando ? "Publicando…" : "Publicar para todos"}</button>
          {cambios && <button type="button" onClick={() => setBorrador(publicado)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-brand-gray">Descartar cambios</button>}
        </div>
      </div>
    </div>
  );
}
