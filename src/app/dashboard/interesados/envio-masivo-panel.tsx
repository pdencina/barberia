"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { Panel } from "@/components/ui/premium";

interface Info { encendido: boolean; maxPorEnvio: number; elegibles: number; excluidos: { sinPermiso: number; baja: number; recientes: number } | null; aviso?: string | null; historial: { id: string; plantilla: string; tema: string | null; elegibles: number; enviados: number; fallidos: number; creado: string }[] }
const hora = (iso: string) => new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const campo = "rounded-xl border border-gray-200 px-3 py-1.5 text-sm";

export default function EnvioMasivoPanel() {
  const [info, setInfo] = useState<Info | null>(null);
  const [tema, setTema] = useState("");
  const [publico, setPublico] = useState("clientes");
  const [plantilla, setPlantilla] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState("");
  const cargar = useCallback(async () => {
    const r = await fetch(`/api/agente/envio-masivo?publico=${publico}${tema ? `&tema=${tema}` : ""}`, { cache: "no-store" });
    if (r.ok) setInfo(await r.json());
  }, [tema, publico]);
  useEffect(() => { cargar(); }, [cargar]);

  async function enviar() {
    setEnviando(true); setMsg("");
    const r = await fetch("/api/agente/envio-masivo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ publico, plantilla, tema: tema || undefined, confirmar }) });
    const j = await r.json().catch(() => ({})); setEnviando(false);
    if (!r.ok) { setMsg(j.error ?? "No se pudo enviar"); return; }
    setMsg(`Listo: ${j.enviados} enviados, ${j.fallidos} fallidos${j.pendientes ? `, ${j.pendientes} quedan para el próximo envío` : ""}.`);
    setConfirmar(""); cargar();
  }
  if (!info) return null;
  const ex = info.excluidos;
  return (
    <Panel title="Envío masivo" subtitle="Solo a quienes tienen permiso de promociones. Se usa una plantilla aprobada por Meta, sin variables y que diga cómo darse de baja (responder BAJA).">
      <div className="space-y-3 text-sm">
        <p className="flex items-center gap-2 text-brand-dark"><Megaphone className="h-4 w-4" /><b>{info.elegibles}</b> personas recibirían el envío{ex ? <span className="text-xs text-brand-gray"> · sin permiso: {ex.sinPermiso} · baja: {ex.baja} · ya recibieron hace poco: {ex.recientes}</span> : null}</p>
        {info.aviso && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{info.aviso}</p>}
        {!info.encendido && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">El envío está apagado. Para encenderlo hay que poner <b>AGENTE_ENVIO_MASIVO=1</b> en Vercel y tener la plantilla aprobada en Meta.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <select value={publico} onChange={(e) => { setPublico(e.target.value); setTema(""); setConfirmar(""); }} className={campo}><option value="clientes">Mis clientes</option><option value="interesados">Interesados</option></select>
          {publico === "interesados" && <select value={tema} onChange={(e) => setTema(e.target.value)} className={campo}><option value="">Todos los temas</option><option value="curso">Solo curso</option><option value="barberia">Solo barbería</option><option value="otro">Otros</option></select>}
          <input value={plantilla} onChange={(e) => setPlantilla(e.target.value.trim())} placeholder="Nombre de la plantilla en Meta (ej: promo_curso)" className={`${campo} min-w-[16rem] flex-1`} />
          <input value={confirmar} onChange={(e) => setConfirmar(e.target.value)} placeholder="Escribe ENVIAR" className={`${campo} w-36`} />
          <button onClick={enviar} disabled={!info.encendido || enviando || confirmar !== "ENVIAR" || !plantilla || info.elegibles === 0} className="rounded-xl bg-brand-blue px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">{enviando ? "Enviando…" : `Enviar (máx. ${info.maxPorEnvio})`}</button>
        </div>
        {msg && <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-brand-dark">{msg}</p>}
        {info.historial.length > 0 && (
          <div><p className="text-xs font-semibold uppercase tracking-wide text-brand-gray">Últimos envíos</p>
            <ul className="mt-1 space-y-1 text-xs text-brand-dark">{info.historial.map((h) => <li key={h.id}>{hora(h.creado)} · <b>{h.plantilla}</b>{h.tema ? ` (${h.tema})` : ""} · {h.enviados} enviados · {h.fallidos} fallidos</li>)}</ul></div>
        )}
      </div>
    </Panel>
  );
}
