"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Paperclip, Send, X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { ACEPTA, MAX_ARCHIVO, fechaCorta } from "@/lib/asesoria/logica";

interface Mensaje { id: number; sender: "negocio" | "asesor" | "sistema"; sender_name: string | null; body: string; file_name: string | null; created_at: string }

// Chat de una consulta, el mismo para los dos lados. Mientras está abierto busca mensajes nuevos cada 4 segundos.
export function ChatAsesoria({ lado, id, onEnviado }: { lado: "negocio" | "asesor"; id: string; onEnviado?: () => void }) {
  const { showToast } = useToast();
  const base = lado === "negocio" ? "/api/asesoria" : "/api/asesor/casos";
  const archivos = lado === "negocio" ? "/api/asesoria/archivo" : "/api/asesor/archivo";
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const ultimo = useRef(0);
  const actual = useRef(id);
  const lista = useRef<HTMLDivElement>(null);
  const elegir = useRef<HTMLInputElement>(null);

  const buscar = useCallback(async () => {
    try {
      const r = await fetch(`${base}/${id}?desde=${ultimo.current}`, { cache: "no-store" });
      const d = await r.json();
      if (actual.current !== id) return;
      if (!r.ok) { setError(d.error || "No se pudo cargar el chat."); return; }
      setError("");
      const nuevos: Mensaje[] = d.mensajes;
      if (nuevos.length) ultimo.current = Math.max(ultimo.current, nuevos[nuevos.length - 1].id);
      setMensajes((m) => { const ya = new Set((m || []).map((x) => x.id)); return [...(m || []), ...nuevos.filter((x) => !ya.has(x.id))]; });
    } catch { if (actual.current === id) setError("Sin conexión. Reintentando..."); }
  }, [base, id]);

  useEffect(() => {
    actual.current = id; ultimo.current = 0;
    setMensajes(null); setError(""); setTexto(""); setArchivo(null);
    buscar();
    const t = setInterval(() => { if (document.visibilityState === "visible") buscar(); }, 4000);
    const ver = () => { if (document.visibilityState === "visible") buscar(); };
    document.addEventListener("visibilitychange", ver);
    return () => { actual.current = ""; clearInterval(t); document.removeEventListener("visibilitychange", ver); };
  }, [id, buscar]);
  useEffect(() => { const l = lista.current; if (l) l.scrollTop = l.scrollHeight; }, [mensajes]);

  const enviar = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (enviando || (!texto.trim() && !archivo)) return;
    setEnviando(true);
    try {
      const f = new FormData();
      f.set("body", texto);
      if (archivo) f.set("file", archivo);
      const r = await fetch(`${base}/${id}`, { method: "POST", body: f });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) showToast(d.error || "No se pudo enviar", "error");
      else { setTexto(""); setArchivo(null); await buscar(); onEnviado?.(); }
    } catch { showToast("No se pudo enviar. Revisa tu conexión.", "error"); }
    setEnviando(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-no-pull-refresh>
      <div ref={lista} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {!mensajes && !error && <p className="text-center text-sm text-brand-gray">Cargando...</p>}
        {error && <p role="alert" className="text-center text-sm text-red-500">{error}</p>}
        {mensajes?.map((m) => m.sender === "sistema" ? (
          <p key={m.id} className="mx-auto max-w-md py-1 text-center text-xs text-brand-gray">{m.body}</p>
        ) : (
          <div key={m.id} className={`flex ${m.sender === lado ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm md:max-w-[70%] ${m.sender === lado ? "bg-brand-blue text-white" : "border border-gray-100 bg-brand-light text-brand-dark"}`}>
              {m.sender !== lado && <p className="mb-0.5 text-xs font-semibold text-brand-blue">{m.sender_name || (m.sender === "asesor" ? "Asesoría" : "Negocio")}</p>}
              {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
              {m.file_name && (
                <a href={`${archivos}/${m.id}`} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-2 break-all underline underline-offset-2"><FileText className="h-4 w-4 flex-shrink-0" />{m.file_name}</a>
              )}
              <p className={`mt-1 text-right text-[11px] ${m.sender === lado ? "text-white/80" : "text-brand-gray"}`}>{fechaCorta(m.created_at)}</p>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={enviar} className="border-t border-gray-100 p-3">
        {archivo && (
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-brand-light px-3 py-2 text-xs text-brand-dark">
            <FileText className="h-4 w-4 flex-shrink-0" /><span className="min-w-0 flex-1 truncate">{archivo.name}</span>
            <button type="button" onClick={() => setArchivo(null)} aria-label="Quitar archivo"><X className="h-4 w-4" /></button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input ref={elegir} type="file" accept={ACEPTA} className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (f && f.size > MAX_ARCHIVO) showToast("El archivo pesa demasiado (máximo 4 MB)", "error"); else if (f) setArchivo(f);
          }} />
          <button type="button" onClick={() => elegir.current?.click()} aria-label="Adjuntar archivo" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-gray-200 text-brand-gray hover:text-brand-blue"><Paperclip className="h-5 w-5" /></button>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} maxLength={4000} placeholder="Escribe un mensaje" aria-label="Mensaje"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); enviar(); } }}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-base text-brand-dark outline-none focus:border-brand-blue md:text-sm" style={{ fieldSizing: "content" } as React.CSSProperties} />
          <button type="submit" disabled={enviando || (!texto.trim() && !archivo)} aria-label="Enviar" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-brand-blue text-white disabled:opacity-40"><Send className="h-5 w-5" /></button>
        </div>
      </form>
    </div>
  );
}
