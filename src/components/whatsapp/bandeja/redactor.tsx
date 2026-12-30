"use client";

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Paperclip, Send, Sparkles } from "lucide-react";
import { enviarJson } from "./comun";
import { promoCursoVigente } from "@/lib/agente/promo-curso";

export interface RedactorRef { texto: () => string; poner: (t: string) => void }
interface Props {
  contacto: string; borrador: string; tieneCurso: boolean; respuestas: { titulo: string; respuesta: string }[];
  onBorrador: (t: string) => void; onEnviar: (texto: string) => void; onAviso: (t: string) => void;
  /** Se mandó una imagen o la malla: hay que volver a leer la conversación. */
  onAdjunto: () => void;
}

/** Achica la foto (máx. 1600 px, JPG) para que pese poco y WhatsApp la acepte. */
async function achicar(f: File): Promise<File> {
  if (f.size <= 1_500_000 && (f.type === "image/jpeg" || f.type === "image/png")) return f;
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob: Blob | null = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("No pude leer la imagen");
  return new File([blob], "imagen.jpg", { type: "image/jpeg" });
}

const BOTON = "inline-flex flex-shrink-0 items-center justify-center gap-1 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50 lg:py-1.5";

/** La caja para escribir. Vive aparte para que teclear no vuelva a dibujar la conversación. */
export const Redactor = forwardRef<RedactorRef, Props>(function Redactor({ contacto, borrador, tieneCurso, respuestas, onBorrador, onEnviar, onAviso, onAdjunto }, ref) {
  const [nuevo, setNuevoLocal] = useState(borrador);
  const [adjuntando, setAdjuntando] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [grande, setGrande] = useState(false);
  const [verRespuestas, setVerRespuestas] = useState(false);
  const archivo = useRef<HTMLInputElement>(null), caja = useRef<HTMLTextAreaElement>(null);
  const setNuevo = (t: string) => { const x = t.slice(0, 1000); setNuevoLocal(x); onBorrador(x); };
  useImperativeHandle(ref, () => ({ texto: () => nuevo, poner: setNuevo }));
  // Crece con lo que se escribe.
  useLayoutEffect(() => { const el = caja.current; if (!el) return; el.style.height = "auto"; el.style.height = grande ? "45vh" : `${Math.min(el.scrollHeight + 2, 160)}px`; }, [nuevo, grande]);

  function enviar() {
    const t = nuevo.trim(); if (!t) return;
    onAviso(""); setNuevo(""); setGrande(false); onEnviar(t);
  }
  async function enviarImagen(f: File | undefined) {
    if (!f) return;
    setAdjuntando(true); onAviso("");
    try {
      const fd = new FormData(); fd.append("contacto", contacto); fd.append("archivo", await achicar(f)); if (nuevo.trim()) fd.append("texto", nuevo.trim());
      const r = await fetch("/api/agente/chats/enviar-imagen", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { onAviso(j.error ?? "No se pudo enviar la imagen"); return; }
      setNuevo(""); onAdjunto();
    } catch (e: any) { onAviso(e?.message ?? "No se pudo enviar la imagen"); }
    finally { setAdjuntando(false); if (archivo.current) archivo.current.value = ""; }
  }
  async function enviarMalla(promo = false) {
    setAdjuntando(true); onAviso("");
    try {
      const r = await enviarJson("/api/agente/chats/enviar-malla", { contacto, promo });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { onAviso(j.error ?? promo ? "No se pudo enviar la promoción" : "No se pudo enviar la malla"); return; }
      onAdjunto();
    } catch { onAviso(promo ? "No se pudo enviar la promoción" : "No se pudo enviar la malla"); }
    finally { setAdjuntando(false); }
  }
  async function corregir() {
    if (!nuevo.trim()) return;
    setCorrigiendo(true); onAviso("");
    const r = await enviarJson("/api/agente/chats/revisar", { texto: nuevo }).catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {}; setCorrigiendo(false);
    if (!r?.ok) { onAviso(j.error ?? "No se pudo corregir"); return; }
    setNuevo(j.texto);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="mt-2 space-y-2">
      {verRespuestas && (
        <div className="max-h-56 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-gray-200 p-2">
          <p className="px-1 text-[11px] text-brand-gray">Toca una para ponerla en el mensaje. Puedes cambiarla antes de enviar.</p>
          {respuestas.map((x, k) => <button key={k} type="button" onClick={() => { setNuevo(nuevo.trim() ? `${nuevo.trimEnd()}\n\n${x.respuesta}` : x.respuesta); setVerRespuestas(false); }} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-brand-blue/5"><span className="block text-xs font-semibold text-brand-dark">{x.titulo}</span><span className="block truncate text-xs text-brand-gray">{x.respuesta}</span></button>)}
        </div>
      )}
      <div className="flex items-end gap-2">
        <textarea ref={caja} value={nuevo} onChange={(e) => setNuevo(e.target.value)} maxLength={1000} rows={1} placeholder="Escribir un mensaje manual…" aria-label="Mensaje" className="min-h-[2.75rem] min-w-0 flex-1 resize-none overscroll-contain rounded-xl border border-gray-200 px-3 py-2.5 text-base sm:text-sm" />
        {/* onPointerDown: que tocar «Enviar» no cierre el teclado del celular. */}
        <button type="submit" onPointerDown={(e) => e.preventDefault()} disabled={!nuevo.trim()} className="inline-flex h-11 items-center gap-1 rounded-xl bg-brand-blue px-3.5 text-sm font-semibold text-white active:opacity-80 disabled:opacity-50"><Send className="h-4 w-4" />Enviar</button>
      </div>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] lg:flex-wrap [&::-webkit-scrollbar]:hidden">
        <input ref={archivo} type="file" accept="image/*" className="hidden" onChange={(e) => enviarImagen(e.target.files?.[0])} />
        <button type="button" onClick={() => archivo.current?.click()} disabled={adjuntando} className={BOTON}><Paperclip className="h-3.5 w-3.5" />{adjuntando ? "Enviando…" : "Enviar imagen"}</button>
        {respuestas.length > 0 && <button type="button" onClick={() => setVerRespuestas((v) => !v)} aria-expanded={verRespuestas} className="inline-flex flex-shrink-0 items-center justify-center gap-1 rounded-xl border border-brand-blue/40 px-3 py-2 text-xs font-semibold text-brand-blue lg:py-1.5">Respuestas guardadas</button>}
        {tieneCurso && promoCursoVigente(Date.now()) && <button type="button" onClick={() => enviarMalla(true)} disabled={adjuntando} className={BOTON}>🎁 Enviar promo del curso</button>}
        {tieneCurso && <button type="button" onClick={() => enviarMalla()} disabled={adjuntando} className={BOTON}>📄 Enviar malla (PDF)</button>}
        <button type="button" onClick={corregir} disabled={corrigiendo || !nuevo.trim()} className={BOTON}><Sparkles className="h-3.5 w-3.5" />{corrigiendo ? "Corrigiendo…" : "Revisar ortografía"}</button>
        <button type="button" onClick={() => setGrande((g) => !g)} className={BOTON}>{grande ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}{grande ? "Achicar caja" : "Agrandar caja"}</button>
      </div>
    </form>
  );
});
