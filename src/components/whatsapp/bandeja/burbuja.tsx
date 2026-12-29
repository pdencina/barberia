"use client";

import { memo, useState } from "react";
import { Bot, GraduationCap, Image as ImagenIcono, UserRound } from "lucide-react";
import { medioDeTexto } from "@/lib/agente/pausa";
import { opcionesEnviadas } from "@/lib/agente/bandeja";
import type { Pendiente } from "@/lib/agente/bandeja-vista";
import { enviarJson, hora, type Msg } from "./comun";

interface Props {
  m: Msg | Pendiente; contacto: string;
  /** Qué decía la opción que tocó el cliente. */
  tocado: string;
  /** Lo último que preguntó el cliente antes de este mensaje. */
  pregunta: string;
  onReintentar: (p: Pendiente) => void; onQuitar: (p: Pendiente) => void;
}

/** Un mensaje. Con la conversación abierta, los que ya están no se vuelven a dibujar. */
export const Burbuja = memo(function Burbuja({ m, contacto, tocado, pregunta, onReintentar, onQuitar }: Props) {
    const pendiente = "estado" in m;
    const agente = m.direccion === "saliente";
    const manual = agente && m.texto.startsWith("[manual] ");
    const opciones = opcionesEnviadas(m), texto = manual ? m.texto.slice(9) : opciones ? opciones.cuerpo : tocado;
    if (m.texto === "[pausa]" || m.texto === "[reanuda]") return <p className="text-center text-[11px] text-brand-gray">{m.texto === "[pausa]" ? "Agente pausado" : "Agente reanudado"} · {hora(m.created_at)}</p>;
    if (m.texto === "[cerrado]") return <p className="text-center text-[11px] text-brand-gray">Caso cerrado · {hora(m.created_at)}</p>;
    return (
      <div className={`flex ${agente ? "justify-end" : "justify-start"}`}>
        <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm shadow-sm ${agente ? "bg-brand-blue text-white" : "bg-white text-brand-dark dark:bg-brand-white"}`}>
          <div className={`mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide ${agente ? "text-white/70" : "text-brand-gray"}`}>{agente ? <Bot className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}{agente ? (manual ? "Tú" : m.tipo === "plantilla" ? "Confirmación" : "Agente") : "Cliente"}{m.tipo === "boton" ? " · tocó" : ""}{m.tipo === "imagen" || m.tipo === "documento" ? <ImagenIcono className="h-3 w-3" /> : null}</div>
          {(() => { const f = !agente ? medioDeTexto(texto) : null; if (!f) return texto.split(/(\*[^*\n]+\*)/).map((t, k) => (/^\*[^*\n]+\*$/.test(t) ? <b key={k}>{t.slice(1, -1)}</b> : t)); const u = `/api/agente/chats/medio?id=${f.id}`; return f.tipo === "imagen" ? <a href={u} target="_blank" rel="noreferrer" className="block"><img src={u} alt="Imagen del cliente" className="max-h-72 rounded-lg" loading="lazy" /><span className="mt-1 block text-[11px] underline">Abrir imagen grande</span></a> : <a href={u} target="_blank" rel="noreferrer" className="underline">Abrir documento</a>; })()}
          {opciones && <div className="mt-2 flex flex-wrap gap-1">{opciones.opciones.map((o, k) => <span key={k} className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">{o}</span>)}</div>}
          <div className={`mt-1 text-right text-[10px] ${agente ? "text-white/60" : "text-brand-gray"}`}>{pendiente && (m as Pendiente).estado === "enviando" ? "Enviando…" : hora(m.created_at)}</div>
          {pendiente && <EstadoEnvio m={m as Pendiente} onReintentar={onReintentar} onQuitar={onQuitar} />}
          {manual && !pendiente && <Aprender contacto={contacto} falta={pregunta} texto={texto} />}
        </div>
      </div>
    );
});

function EstadoEnvio({ m, onReintentar, onQuitar }: { m: Pendiente; onReintentar: (p: Pendiente) => void; onQuitar: (p: Pendiente) => void }) {
  if (m.estado !== "falla") return null;
  return (
    <div role="alert" className="mt-2 rounded-lg bg-white p-2 text-left text-xs text-red-700">
      <p>{m.error ?? "No se pudo enviar"}</p>
      <div className="mt-1.5 flex gap-2">
        <button type="button" onClick={() => onReintentar(m)} className="rounded-lg bg-brand-blue px-3 py-1.5 font-semibold text-white">Reintentar</button>
        <button type="button" onClick={() => onQuitar(m)} className="rounded-lg border border-gray-200 px-3 py-1.5 font-semibold text-brand-dark">Quitar</button>
      </div>
    </div>
  );
}

type Paso = { paso: "pensando" | "revisar" | "guardando" | "listo"; tema: string; respuesta: string; frases: string; error: string };
/** Enseñarle al agente la respuesta que escribió una persona. */
function Aprender({ contacto, falta, texto }: { contacto: string; falta: string; texto: string }) {
  const [aprendiendo, setAprendiendo] = useState<Paso | null>(null);
  async function aprenderDe() {
    const base = { tema: "", respuesta: "", frases: "", error: "" };
    setAprendiendo({ ...base, paso: "pensando" });
    const r = await enviarJson("/api/agente/chats/aprender", { accion: "proponer", contacto, falta, texto }).catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {};
    if (!r?.ok) { setAprendiendo({ ...base, paso: "revisar", error: j.error ?? "No se pudo preparar" }); return; }
    setAprendiendo({ ...base, paso: "revisar", tema: j.tema, respuesta: j.respuesta, frases: (j.claves as string[]).join(", ") });
  }
  async function guardarAprendido() {
    if (!aprendiendo) return;
    const a = aprendiendo; setAprendiendo({ ...a, paso: "guardando", error: "" });
    const r = await enviarJson("/api/agente/chats/aprender", { accion: "guardar", tema: a.tema, respuesta: a.respuesta, claves: a.frases.split(",") }).catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {};
    setAprendiendo(r?.ok ? { ...a, paso: "listo" } : { ...a, paso: "revisar", error: j.error ?? "No se pudo guardar" });
  }
  return (<>
    <button type="button" onClick={aprenderDe} disabled={!!aprendiendo && aprendiendo.paso !== "listo"} className="mt-1 inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/25"><GraduationCap className="h-3 w-3" />Aprender de esta respuesta</button>
    {aprendiendo && (
      <div className="mt-2 rounded-xl bg-white p-3 text-left text-brand-dark">
        {aprendiendo.paso === "pensando" && <p className="text-xs">Preparando…</p>}
        {aprendiendo.paso === "listo" && <p role="status" className="text-xs font-semibold text-emerald-700">Aprendida. El agente la usará cuando le escriban algo así.</p>}
        {(aprendiendo.paso === "revisar" || aprendiendo.paso === "guardando") && (<>
          <p className="text-xs font-semibold">Esto aprenderá (revísalo)</p>
          {aprendiendo.error && <p className="mt-1 text-xs text-red-600">{aprendiendo.error}</p>}
          <label className="mt-2 block text-[11px] font-semibold text-brand-gray">Respuesta para cualquier cliente<textarea value={aprendiendo.respuesta} onChange={(e) => setAprendiendo({ ...aprendiendo, respuesta: e.target.value })} maxLength={700} rows={4} className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-1 text-sm font-normal" /></label>
          <label className="mt-2 block text-[11px] font-semibold text-brand-gray">Frases que diría el cliente (separadas por coma)<input value={aprendiendo.frases} onChange={(e) => setAprendiendo({ ...aprendiendo, frases: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-1 text-sm font-normal" /></label>
          <div className="mt-2 flex gap-2"><button onClick={guardarAprendido} disabled={aprendiendo.paso === "guardando" || !aprendiendo.respuesta.trim()} className="rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{aprendiendo.paso === "guardando" ? "Guardando…" : "Guardar respuesta"}</button><button onClick={() => setAprendiendo(null)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold">Cancelar</button></div>
        </>)}
      </div>
    )}
  </>);
}
