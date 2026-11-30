"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { todayInChile } from "@/lib/utils";
import { etiquetaFecha } from "@/lib/oti/bloqueo";
import type { PedidoDiaExtra } from "@/lib/oti/dia-extra";

interface Pro { id: string; name: string; habitual: string | null; extra: { desde: string; hasta: string } | null; sugerido: { desde: string; hasta: string }; bloqueado: string | null }
type Previo = { barberId: string; desde: string | null; hasta: string | null };

// Tarjeta de Oti para abrir un dia extra: viene llena con lo que entendio y lo que falte se completa aqui mismo.
export function DiaExtraCard({ pedido, onVerCalendario }: { pedido: PedidoDiaExtra; onVerCalendario: (fecha: string) => void }) {
  const [fecha, setFecha] = useState(pedido.fecha || "");
  const [pros, setPros] = useState<Pro[] | null>(null);
  const [sel, setSel] = useState<string[]>(pedido.profesionales);
  const [desde, setDesde] = useState(pedido.desde || "");
  const [hasta, setHasta] = useState(pedido.hasta || "");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState<null | { texto: string; previo: Previo[] | null }>(null);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (!fecha) { setPros(null); return; }
    let vivo = true;
    setError(null); setPros(null);
    fetch(`/api/oti/dia-extra?date=${fecha}`, { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => {
        if (!vivo) return;
        if (!ok || d?.migracionPendiente) { setError(d?.migracionPendiente ? "Falta aplicar la migración 195 (días extra)." : d?.error || "No pude revisarlo."); return; }
        const lista: Pro[] = d.profesionales || [];
        setPros(lista);
        setSel((s) => { const v = s.filter((id) => lista.some((p) => p.id === id)); return v.length ? v : lista.length === 1 ? [lista[0].id] : []; });
      })
      .catch(() => { if (vivo) setError("No pude conectar. Intenta de nuevo."); });
    return () => { vivo = false; };
  }, [fecha, vuelta]);

  // Sin horas dichas: se proponen las habituales de la primera persona elegida.
  const primero = pros?.find((p) => p.id === sel[0]);
  const ini = desde || primero?.extra?.desde || primero?.sugerido.desde || "10:00";
  const fin = hasta || primero?.extra?.hasta || primero?.sugerido.hasta || "18:00";
  const elegidos = (pros || []).filter((p) => sel.includes(p.id));
  const conExtra = elegidos.filter((p) => p.extra);

  const guardar = async (accion?: "quitar" | "restaurar", previo?: Previo[] | null) => {
    setOcupado(true); setError(null);
    try {
      const res = await fetch("/api/oti/dia-extra", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: fecha, accion, previo, barberIds: accion === "quitar" ? conExtra.map((p) => p.id) : sel, desde: ini, hasta: fin }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setError(d?.error || "No pude hacerlo. Intenta de nuevo."); return; }
      try { window.dispatchEvent(new Event("horarios-changed")); } catch {}
      const quien = elegidos.map((p) => p.name).join(", ");
      if (accion === "restaurar") setHecho({ texto: "Deshecho: quedó como estaba.", previo: null });
      else if (accion === "quitar") setHecho({ texto: `Listo, quité el día extra del ${etiquetaFecha(fecha)}. Las citas ya agendadas no se tocan.`, previo: d.previo });
      else setHecho({ texto: `Listo. ${quien} atiende el ${etiquetaFecha(fecha)} de ${ini} a ${fin}. Ya puedes agendar en el Calendario y tus clientes pueden reservar online. El resto de la semana no cambió.`, previo: d.previo });
    } catch { setError("No pude conectar. Intenta de nuevo."); }
    finally { setOcupado(false); }
  };

  const campo = "rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-brand-dark dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100";
  return (
    <div className="max-w-[92%] space-y-2 rounded-2xl border border-brand-blue/30 bg-white px-3 py-3 text-sm dark:bg-gray-900">
      {hecho ? (
        <>
          <p className="text-brand-dark dark:text-gray-100">{hecho.texto}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onVerCalendario(fecha)} className="inline-flex items-center gap-1 rounded-xl bg-brand-blue px-3 py-1.5 text-xs font-semibold text-white">Ver ese día y agendar <ArrowRight className="h-3 w-3" /></button>
            {hecho.previo && <button type="button" disabled={ocupado} onClick={() => guardar("restaurar", hecho.previo)} className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-gray disabled:opacity-50 dark:border-gray-700">Deshacer</button>}
          </div>
        </>
      ) : (
        <>
          <p className="font-bold text-brand-dark dark:text-gray-100">Abrir un día extra</p>
          <p className="text-xs text-brand-gray">Solo esa fecha. Tu horario semanal no cambia.</p>
          <label className="flex items-center gap-2 text-xs text-brand-gray">Fecha
            <input type="date" min={todayInChile()} value={fecha} onChange={(e) => setFecha(e.target.value)} className={campo} />
          </label>
          {fecha && <p className="text-xs font-semibold text-brand-dark dark:text-gray-200">{etiquetaFecha(fecha)}</p>}
          {fecha && !pros && !error && <p className="text-xs text-brand-gray">Revisando…</p>}
          {pros && (
            <>
              <p className="text-xs text-brand-gray">{pros.length ? "¿Quién atiende? Toca los nombres." : "No hay profesionales que puedas cambiar."}</p>
              <div className="flex flex-wrap gap-1.5">
                {pros.map((p) => <button key={p.id} type="button" aria-pressed={sel.includes(p.id)} onClick={() => setSel((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} className={`rounded-full border px-3 py-1 text-xs font-semibold ${sel.includes(p.id) ? "border-brand-blue bg-brand-blue text-white" : "border-gray-200 text-brand-gray dark:border-gray-700"}`}>{p.name}</button>)}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-brand-gray">
                De <input type="time" aria-label="Desde" value={ini} onChange={(e) => setDesde(e.target.value)} className={campo} />
                a <input type="time" aria-label="Hasta" value={fin} onChange={(e) => setHasta(e.target.value)} className={campo} />
              </div>
              {elegidos.map((p) => (p.extra || p.habitual || p.bloqueado) && (
                <p key={p.id} className="text-xs text-amber-700 dark:text-amber-400">
                  {p.extra ? `${p.name} ya tiene ese día abierto de ${p.extra.desde} a ${p.extra.hasta}. ` : p.habitual ? `${p.name} ya atiende ese día de ${p.habitual}; si confirmas, ese día quedará con las horas de arriba. ` : ""}
                  {p.bloqueado ? `Ojo: ${p.name} ${p.bloqueado} ese día; quítalo o no se podrá reservar.` : ""}
                </p>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={ocupado || !sel.length || fin <= ini} onClick={() => guardar()} className="rounded-xl bg-brand-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{ocupado ? "Guardando…" : "Sí, abrir ese día"}</button>
                {conExtra.length > 0 && <button type="button" disabled={ocupado} onClick={() => guardar("quitar")} className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-500 disabled:opacity-50">Quitar día extra</button>}
                {pros.some((p) => sel.includes(p.id) && p.habitual) && <button type="button" onClick={() => onVerCalendario(fecha)} className="rounded-xl border border-brand-blue/40 px-3 py-1.5 text-xs font-semibold text-brand-blue">Solo ver el calendario</button>}
              </div>
            </>
          )}
          {error && <p className="rounded-lg bg-red-50 px-2 py-1 text-xs font-medium text-red-600">{error} {fecha && <button type="button" className="underline" onClick={() => setVuelta((v) => v + 1)}>Reintentar</button>}</p>}
        </>
      )}
    </div>
  );
}
