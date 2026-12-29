"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, CheckCheck, ExternalLink, Megaphone, MessageCircle, Pause, Play, Sparkles } from "lucide-react";
import { esMarcaPausa, estaPausado } from "@/lib/agente/pausa";
import { textoTocado } from "@/lib/agente/bandeja";
import { alFinal, conPendientes, type Pendiente } from "@/lib/agente/bandeja-vista";
import { writeCache } from "@/lib/swr-cache";
import { Burbuja } from "./burbuja";
import { contactoConv, cuando, enviarJson, hora, nombreConv, telefonoBonito, TEMAS_FICHA, type Conv, type Msg } from "./comun";
import { claveHilo, hiloGuardado, pedirHilo, pedirMensajes, unir, type DatosHilo } from "./datos-hilo";
import { Redactor, type RedactorRef } from "./redactor";

const VENTANA_MS = 24 * 3600000; // WhatsApp e Instagram solo dejan responder hasta 24 h después del último mensaje del cliente
const POR_TANDA = 60;

interface Props {
  conv: Conv; base: string | null; tieneCurso: boolean; cerrando: boolean; pendientes: Pendiente[]; borrador: string;
  onBorrador: (contacto: string, t: string) => void; onEnviar: (c: Conv, texto: string, mensajes: Msg[]) => void;
  onReintentar: (p: Pendiente) => void; onQuitar: (p: Pendiente) => void;
  onVolver: () => void; onTodos: () => void; onCerrarCaso: (c: Conv) => Promise<void>; onCambio: () => void;
}

/** La conversación abierta. En el celular ocupa toda la pantalla; en el computador, la columna derecha. Se monta de nuevo por cada contacto. */
export function Hilo({ conv, base, tieneCurso, cerrando, pendientes, borrador, onBorrador, onEnviar, onReintentar, onQuitar, onVolver, onTodos, onCerrarCaso, onCambio }: Props) {
  const contacto = conv.contacto;
  const [datos, setDatos] = useState<DatosHilo | null>(() => hiloGuardado(base, contacto));
  const [cargado, setCargado] = useState(false), [fallo, setFallo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [revision, setRevision] = useState<{ resumen: string; estado: string; alertas: string[] } | null>(null);
  const [revisando, setRevisando] = useState(false), [pausando, setPausando] = useState(false);
  const [tope, setTope] = useState(POR_TANDA);
  const [hayNuevos, setHayNuevos] = useState(false);
  const marco = useRef<HTMLDivElement>(null), caja = useRef<HTMLDivElement>(null), dentro = useRef<HTMLDivElement>(null), redactor = useRef<RedactorRef>(null);
  const pegado = useRef(true), altoAntes = useRef<number | null>(null), version = useRef(""), turno = useRef(0), aplicado = useRef(0), vivo = useRef(true);
  const alturaAntes = useRef(0);
  const mensajes = datos?.mensajes ?? VACIO;

  // Una respuesta que se pidió antes que otra ya mostrada llegó tarde: se descarta.
  const leerTodo = useCallback(async () => {
    const n = ++turno.current, d = await pedirHilo(base, contacto);
    if (!vivo.current) return;
    setCargado(true); setFallo(!d);
    if (d && n > aplicado.current) { aplicado.current = n; setDatos((a) => unir(a, d)); }
  }, [base, contacto]);
  const leerMensajes = useCallback(async () => {
    const n = ++turno.current, r = await pedirMensajes(contacto, version.current);
    if (!vivo.current || !r || n < aplicado.current) return false;
    aplicado.current = n; version.current = r.version;
    setDatos((a) => unir(a, { mensajes: r.mensajes, ficha: a?.ficha ?? null, respuestas: a?.respuestas ?? [] }));
    return true;
  }, [contacto]);

  useEffect(() => { vivo.current = true; leerTodo(); return () => { vivo.current = false; }; }, [leerTodo]);
  // Refresco: solo los mensajes cada 6 s; la ficha del cliente, una vez por minuto o si la conversación avanzó.
  useEffect(() => {
    let vueltas = 0, ocupado = false, primera = true;
    const tic = async () => {
      if (document.hidden || ocupado) return; ocupado = true;
      const cambio = await leerMensajes();
      if ((cambio && !primera) || ++vueltas % 10 === 0) await leerTodo();
      if (cambio) primera = false;
      ocupado = false;
    };
    const alVolver = () => { if (!document.hidden) tic(); };
    const t = setInterval(tic, 6000); document.addEventListener("visibilitychange", alVolver);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, [leerMensajes, leerTodo]);
  const confirmados = pendientes.filter((p) => p.estado === "enviado").length;
  useEffect(() => { if (confirmados) leerMensajes(); }, [confirmados, leerMensajes]);
  useEffect(() => { if (datos) writeCache(claveHilo(base, contacto), datos, "memory"); }, [datos, base, contacto]);

  // Baja sola únicamente si se está mirando el final; si se está leyendo más arriba, no se mueve.
  const bajar = useCallback(() => { const el = caja.current; if (el) el.scrollTop = el.scrollHeight; pegado.current = true; setHayNuevos(false); }, []);
  useLayoutEffect(() => {
    const a = caja.current, b = dentro.current; if (!a || !b) return;
    a.scrollTop = a.scrollHeight;
    const o = new ResizeObserver(() => { if (pegado.current) { a.scrollTop = a.scrollHeight; alturaAntes.current = a.scrollTop; } });
    o.observe(a); o.observe(b); return () => o.disconnect();
  }, []);
  const ultimoId = mensajes[mensajes.length - 1]?.id, idAntes = useRef(ultimoId);
  useEffect(() => { if (idAntes.current && ultimoId !== idAntes.current && !pegado.current) setHayNuevos(true); idAntes.current = ultimoId; }, [ultimoId]);
  // Al mostrar mensajes anteriores, lo que se estaba leyendo queda en su lugar.
  useLayoutEffect(() => { const el = caja.current; if (el && altoAntes.current !== null) { el.scrollTop += el.scrollHeight - altoAntes.current; altoAntes.current = null; } }, [tope]);

  // Celular: la pantalla del chat mide lo que deja libre el teclado.
  useEffect(() => {
    const v = window.visualViewport, el = marco.current; if (!v || !el) return;
    const ajustar = () => { el.style.setProperty("--alto-chat", `${v.height}px`); el.style.setProperty("--arriba-chat", `${v.offsetTop}px`); };
    ajustar(); v.addEventListener("resize", ajustar); v.addEventListener("scroll", ajustar);
    return () => { v.removeEventListener("resize", ajustar); v.removeEventListener("scroll", ajustar); };
  }, []);

  const lineas = useMemo(() => {
    let pregunta = "";
    return mensajes.map((m, i) => {
      const x = { tocado: textoTocado(mensajes, i), pregunta: pregunta.slice(0, 500) || "Consulta del cliente" };
      if (m.direccion === "entrante" && !esMarcaPausa(m.texto)) pregunta = m.texto;
      return x;
    });
  }, [mensajes]);
  const todos = useMemo(() => conPendientes(mensajes, pendientes, contacto), [mensajes, pendientes, contacto]);
  // Leyendo más arriba, el primer mensaje dibujado queda fijo: si no, cada mensaje nuevo sacaría uno de arriba y movería la vista.
  const primero = useRef<string | null>(null), ultimos = Math.max(0, todos.length - tope);
  const fijo = pegado.current ? -1 : todos.findIndex((m) => m.id === primero.current), desde = fijo >= 0 ? Math.min(fijo, ultimos) : ultimos;
  primero.current = todos[desde]?.id ?? null;
  useLayoutEffect(() => { const el = caja.current; if (el && pegado.current) { el.scrollTop = el.scrollHeight; alturaAntes.current = el.scrollTop; } }, [todos]);
  const pausado = useMemo(() => (mensajes.length ? estaPausado([...mensajes].reverse()) : !!conv.pausado), [mensajes, conv.pausado]);
  const ultimoCliente = useMemo(() => [...mensajes].reverse().find((m) => m.direccion === "entrante")?.created_at, [mensajes]) ?? conv.ultimoCliente ?? null;
  const puedeEscribir = !ultimoCliente || Date.now() - Date.parse(ultimoCliente) < VENTANA_MS;
  const espera = conv.etiquetas?.includes("persona") ? conv.espera ?? null : null;
  const ficha = datos?.ficha ?? null;
  const sub = conv.canal === "instagram" ? `Instagram · ${contactoConv(conv)}` : `WhatsApp · ${telefonoBonito(conv.telefono)}`;

  async function pausar() {
    setPausando(true); setAviso("");
    const r = await enviarJson("/api/agente/chats/pausa", { contacto, pausar: !pausado }).catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {};
    if (r?.ok) { await leerMensajes(); onCambio(); } else setAviso(j.error ?? "No se pudo cambiar");
    setPausando(false);
  }
  async function revisar() {
    setRevisando(true); setAviso("");
    const r = await enviarJson("/api/agente/chats/revisar", { contacto }).catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {}; if (!vivo.current) return;
    setRevisando(false);
    if (!r?.ok) { setAviso(j.error ?? "No se pudo revisar"); return; }
    setRevision(j);
    if (j.respuesta && !redactor.current?.texto().trim()) redactor.current?.poner(j.respuesta);
  }

  return (
    <div ref={marco} data-pull-refresh-block className="chat-abierto flex flex-col bg-white dark:bg-brand-white lg:h-[calc(100dvh-14.5rem)] lg:min-h-[480px] lg:rounded-2xl lg:border lg:border-gray-100">
      <header className="flex flex-shrink-0 items-center gap-2 border-b border-gray-100 px-2 py-2 dark:border-white/10 lg:px-4">
        <button onClick={onVolver} aria-label="Volver" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-brand-dark active:bg-gray-100 lg:h-9 lg:w-9"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1"><h3 className="truncate text-[15px] font-bold text-brand-dark">{nombreConv(conv)}</h3><p className="truncate text-[11px] text-brand-gray">{sub}</p></div>
        <button onClick={pausar} disabled={pausando} className={`inline-flex h-10 flex-shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold disabled:opacity-50 lg:h-9 ${pausado ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-amber-300 text-amber-800"}`}>{pausado ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}{pausando ? "…" : pausado ? "Reanudar" : "Pausar"}</button>
        <button onClick={revisar} disabled={revisando} aria-label="Revisar con IA" className="inline-flex h-10 flex-shrink-0 items-center gap-1 rounded-xl border border-gray-200 px-2.5 text-xs font-semibold text-brand-dark disabled:opacity-50 lg:h-9"><Sparkles className="h-3.5 w-3.5" />{revisando ? "…" : <>IA<span className="hidden lg:inline">: revisar</span></>}</button>
        <button onClick={onTodos} aria-label="Todos los mensajes" title="Todos los mensajes" className="hidden h-9 flex-shrink-0 items-center gap-1 rounded-xl border border-gray-200 px-2.5 text-xs font-semibold text-brand-dark lg:inline-flex"><MessageCircle className="h-3.5 w-3.5" />Todos</button>
      </header>

      <div className="max-h-[38%] flex-shrink-0 space-y-2 overflow-y-auto overscroll-contain px-3 pt-2 empty:hidden lg:px-4">
        {conv.publicidad && <p className="flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900"><Megaphone className="mt-0.5 h-4 w-4 flex-shrink-0" /><span>Vino por {conv.publicidad.tipo === "anuncio" ? "el anuncio" : "la publicación"} <b>{conv.publicidad.nombre}</b> · {hora(conv.publicidad.llegada)}</span></p>}
        {ficha && (
          <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark dark:border-white/10 dark:bg-transparent">
            {!ficha.cliente && <p className="font-semibold">Aún no es cliente registrado</p>}
            {ficha.proximas.length > 0
              ? <ul className="space-y-0.5">{ficha.proximas.map((p, i) => <li key={i}>📅 <b>{cuando(p.inicio)}</b> con <b>{p.profesional}</b> <span className="text-xs text-brand-gray">({p.estado})</span></li>)}</ul>
              : <p className="text-brand-gray">📅 Sin próxima hora{ficha.ultima && <> · última visita: <b className="text-brand-dark">{cuando(ficha.ultima.inicio)}</b> con <b className="text-brand-dark">{ficha.ultima.profesional}</b> <span className="text-xs">({ficha.ultima.estado})</span></>}</p>}
            <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold text-brand-blue">De dónde llegó</summary><p className="mt-1 text-xs text-brand-gray">{ficha.interesado ? `Escribió por primera vez ${hora(ficha.interesado.primeraVez)} · consultó por ${TEMAS_FICHA[ficha.interesado.tema] ?? ficha.interesado.tema}` : "Sin registro de primer contacto"} · {ficha.interesado?.origen ? <b className="text-brand-dark">Viene de: {ficha.interesado.origen}</b> : "Origen: no viene de un anuncio detectado"}</p></details>
          </div>
        )}
        {espera && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            <p><b>Te necesita:</b> {espera.motivo}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {puedeEscribir && <button onClick={revisar} disabled={revisando} className="inline-flex items-center gap-1 rounded-lg bg-brand-blue px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 lg:py-1.5"><Sparkles className="h-3.5 w-3.5" />{revisando ? "Escribiendo…" : "Escribir respuesta con IA"}</button>}
              <button onClick={() => onCerrarCaso(conv).then(leerMensajes)} disabled={cerrando} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-brand-dark disabled:opacity-50 lg:py-1.5"><CheckCheck className="h-3.5 w-3.5" />Ya está resuelto</button>
            </div>
          </div>
        )}
        {pausado && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"><b>Agente pausado en este chat.</b> No responde nada a este cliente. Si manda una imagen, te llega aquí y se le acusa recibo.</div>}
        {revision && (
          <div className={`rounded-xl border px-3 py-2 text-sm ${revision.estado === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : revision.estado === "urgente" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
            <p className="font-semibold">{revision.estado === "ok" ? "Todo bien" : revision.estado === "urgente" ? "Urgente" : "Revisar"}</p>
            <p className="mt-0.5">{revision.resumen}</p>
            {revision.alertas.length > 0 && <ul className="mt-1 list-disc pl-5">{revision.alertas.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          </div>
        )}
      </div>

      <div className="relative mt-2 min-h-0 flex-1">
        <div ref={caja} onScroll={(e) => {
          // Solo se suelta del final si la persona subió; que el contenido crezca no cuenta.
          const y = e.currentTarget.scrollTop, subio = y < alturaAntes.current - 1; alturaAntes.current = y;
          if (alFinal(e.currentTarget)) pegado.current = true; else if (subio) pegado.current = false;
          if (pegado.current && hayNuevos) setHayNuevos(false); }} className="h-full overflow-y-auto overscroll-contain bg-gray-50 dark:bg-black/20 lg:mx-4 lg:rounded-xl">
          <div ref={dentro} className="space-y-2 p-3">
            {desde > 0 && <button onClick={() => { altoAntes.current = caja.current?.scrollHeight ?? null; pegado.current = false; setTope((t) => t + 120); }} className="mx-auto block rounded-full bg-white px-4 py-2 text-xs font-semibold text-brand-blue shadow-sm">Ver mensajes anteriores</button>}
            {!datos && !fallo && <div role="status" aria-label="Cargando conversación" className="space-y-3 pt-2">{["w-3/5", "ml-auto w-2/3", "w-1/2", "ml-auto w-3/5"].map((c, i) => <div key={i} className={`h-12 rounded-2xl bg-gray-200/70 motion-safe:animate-pulse ${c}`} />)}</div>}
            {fallo && !datos && <p className="py-6 text-center text-sm text-brand-gray">No se pudo cargar. <button onClick={leerTodo} className="font-semibold text-brand-blue underline">Reintentar</button></p>}
            {cargado && datos && todos.length === 0 && <p className="py-6 text-center text-sm text-brand-gray">Sin mensajes guardados.</p>}
            {todos.slice(desde).map((m, k) => { const l = lineas[desde + k]; return <Burbuja key={m.id} m={m} contacto={contacto} tocado={l?.tocado ?? m.texto} pregunta={l?.pregunta ?? ""} onReintentar={onReintentar} onQuitar={onQuitar} />; })}
          </div>
        </div>
        {hayNuevos && <button onClick={bajar} className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-brand-blue px-4 py-2 text-xs font-semibold text-white shadow-lg"><ArrowDown className="h-3.5 w-3.5" />Mensajes nuevos</button>}
      </div>

      <div className="flex-shrink-0 px-3 pb-2 lg:px-4 lg:pb-3">
        {aviso && <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{aviso}</p>}
        {!puedeEscribir ? (
          <div className="mt-2 rounded-xl border border-gray-200 px-3 py-3 text-sm text-brand-dark">
            Pasaron más de 24 horas desde su último mensaje: ya no se le puede responder desde aquí.
            {conv.canal !== "instagram" && conv.telefono && <a href={`https://wa.me/${conv.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="mt-2 flex w-fit items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold hover:border-brand-blue/50"><ExternalLink className="h-3.5 w-3.5" />Escribirle desde mi WhatsApp</a>}
          </div>
        ) : (
          <Redactor ref={redactor} contacto={contacto} borrador={borrador} tieneCurso={tieneCurso} respuestas={datos?.respuestas ?? VACIO} onBorrador={(t) => onBorrador(contacto, t)} onAviso={setAviso} onAdjunto={() => { pegado.current = true; leerMensajes(); }}
            onEnviar={(t) => { pegado.current = true; onEnviar(conv, t, mensajes); }} />
        )}
        <p className="mt-1 text-[11px] text-brand-gray">{pausado ? "El agente está pausado en este chat." : "El agente puede seguir respondiéndole."}</p>
      </div>
    </div>
  );
}
const VACIO: any[] = [];
