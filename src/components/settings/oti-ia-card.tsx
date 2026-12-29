"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/toast";

// Interruptor de Oti inteligente y contador de resultados (Configuración › Mensajes, solo administrador). Apagado por defecto.
const TAREA: Record<string, string> = { agendar_cita: "citas agendadas", mover_cita: "citas movidas", cancelar_cita: "citas canceladas", marcar_no_llego: "«no llegó»", bloquear_agenda: "agendas cerradas", quitar_bloqueo: "bloqueos quitados", abrir_dia_extra: "días extra", crear_nota: "notas" };
const n = (x: number) => Number(x || 0).toLocaleString("es-CL");

export function OtiIaCard() {
  const { showToast } = useToast();
  const [d, setD] = useState<any>(null);
  const [guardando, setGuardando] = useState(false);
  const cargar = useCallback(() => { fetch("/api/oti/ia/config", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, []);
  useEffect(cargar, [cargar]);

  const guardar = async (cambio: Record<string, unknown>) => {
    setGuardando(true);
    try {
      const r = await fetch("/api/oti/ia/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cambio) });
      const x = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(x.error || "No se pudo guardar");
      showToast("Guardado", "success"); cargar();
    } catch (e: any) { showToast(e?.message || "No se pudo guardar", "error"); } finally { setGuardando(false); }
  };

  // Un negocio que aún no lo tiene disponible no ve nada; re-booking (super admin) sí, para habilitarlo.
  if (!d || d.migracionPendiente || (!d.disponible && !d.esSuper)) return null;
  const pct = d.tope > 0 ? Math.min(100, Math.round((d.tokens / d.tope) * 100)) : 100;
  return (
    <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-brand-white md:p-6">
      <div>
        <h2 className="font-bold text-brand-dark">Oti inteligente</h2>
        <p className="text-xs text-brand-gray">Oti entiende lo que le escriban y hace la tarea en el chat: agendar, mover o cancelar citas, cerrar horas y responder consultas. Antes de cambiar algo, siempre pide el sí.</p>
      </div>
      {d.esSuper && (
        <label className="flex items-start gap-3"><input type="checkbox" checked={d.disponible} disabled={guardando} onChange={(e) => guardar({ disponible: e.target.checked })} className="mt-1 h-5 w-5" />
          <span className="text-sm font-medium text-brand-dark">Disponible para este negocio (solo lo ve re-booking)</span></label>
      )}
      <label className="flex items-start gap-3">
        <input type="checkbox" checked={d.activa} disabled={guardando || !d.disponible} onChange={(e) => guardar({ activa: e.target.checked })} className="mt-1 h-5 w-5" />
        <span>
          <span className="block text-sm font-medium text-brand-dark">Encender Oti inteligente</span>
          <span className="block text-xs text-brand-gray">Vale para todo el equipo. Recepción y profesionales no ven la plata del negocio, y cada profesional solo cambia su propia agenda.</span>
        </span>
      </label>
      {!d.llave && <p className="text-xs text-red-500">Falta la llave de la IA en el servidor: Oti seguirá respondiendo con sus reglas.</p>}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[["Preguntas", d.preguntas], ["Tareas hechas", d.hechas], ["No supo hacer", d.noEntendidas]].map(([t, v]) => (
          <div key={t} className="rounded-xl bg-brand-light/70 px-2 py-3"><p className="text-lg font-bold text-brand-dark">{n(v)}</p><p className="text-[11px] text-brand-gray">{t}</p></div>
        ))}
      </div>
      {d.hechas > 0 && <p className="text-xs text-brand-gray">Este mes: {Object.entries(d.porTarea as Record<string, number>).map(([k, v]) => `${n(v)} ${TAREA[k] || k}`).join(" · ")}{d.deshechas ? ` · ${n(d.deshechas)} ${d.deshechas === 1 ? "deshecha" : "deshechas"} después` : ""}</p>}
      <div>
        <div className="h-2 overflow-hidden rounded-full bg-gray-100"><div className={`h-full ${pct >= 90 ? "bg-red-500" : "bg-brand-blue"}`} style={{ width: `${pct}%` }} /></div>
        <p className="mt-1 text-[11px] text-brand-gray">{n(d.tokens)} de {n(d.tope)} tokens del mes. Al llegar al tope, Oti sigue con sus reglas hasta el día 1.</p>
      </div>
      {d.ultimasSinEntender?.length > 0 && (
        <details className="text-xs text-brand-gray"><summary className="cursor-pointer font-semibold">Lo último que no supo hacer</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{d.ultimasSinEntender.map((x: any, i: number) => <li key={i}>{x.texto}</li>)}</ul></details>
      )}
    </div>
  );
}
