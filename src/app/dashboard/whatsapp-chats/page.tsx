"use client";

import { CanalIcono } from "@/components/canal-icono";
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, ArrowLeft, Bot, UserRound, RefreshCw, Send, Sparkles, Image as ImagenIcono, Pause, Play, Maximize2, Minimize2, GraduationCap, Paperclip, Search, Settings2, CheckCheck, ExternalLink, Megaphone } from "lucide-react";
import { esMarcaPausa, estaPausado, medioDeTexto } from "@/lib/agente/pausa";
import { agruparPorAnuncio, horasParaRetomar, opcionesEnviadas, ordenarBandeja, pasaFiltro, textoTocado, type FiltroBandeja, type Publicidad, type TemaChat } from "@/lib/agente/bandeja";
import { Panel } from "@/components/ui/premium";
import { AprenderPanel } from "@/components/whatsapp/aprender-panel";
import { ProbarAgente } from "@/components/whatsapp/probar-agente";

interface Resumen { conversaciones: number; persona: number; confuso: number; confirmacion: number; consulta: number; confirmacionesEnviadas: number; confirmadas: number; canceladas: number; salud: { clientesNuevos: number; reservasAgente: number; mensajesFallidos: number; enviosFallidos: number; ultimoEntrante: string | null } | null }
type Etiqueta = "persona" | "confuso" | "confirmacion" | "consulta";
const ETIQUETAS: { clave: Etiqueta; titulo: string; corto: string; color: string }[] = [
  { clave: "persona", titulo: "Esperan a una persona", corto: "Responder", color: "bg-red-100 text-red-700" },
  { clave: "confuso", titulo: "No entendidas hoy", corto: "No entendida", color: "bg-amber-100 text-amber-800" },
  { clave: "consulta", titulo: "Dudas y consultas hoy", corto: "Consulta", color: "bg-sky-100 text-sky-800" },
  { clave: "confirmacion", titulo: "De confirmación hoy", corto: "Confirmación", color: "bg-emerald-100 text-emerald-700" },
];
type Filtro = FiltroBandeja | "confuso";
const FILTROS: { clave: Filtro; titulo: string }[] = [
  { clave: "persona", titulo: "Te necesitan" }, { clave: "conversaciones", titulo: "Conversaciones" }, { clave: "publicidad", titulo: "Publicidad" }, { clave: "curso", titulo: "Curso" }, { clave: "cita", titulo: "Citas" },
  { clave: "confuso", titulo: "No entendidas" }, { clave: "confirmaciones", titulo: "Solo confirmaciones" },
];
interface Conv { retomar?: string | null; publicidad?: Publicidad | null; tema?: TemaChat; soloConfirmacion?: boolean; caliente?: boolean; espera?: { motivo: string; desde: string; urgente: boolean } | null; ultimoCliente?: string | null; canal?: "whatsapp" | "instagram"; usuario?: string | null; pausado?: boolean; porConfirmar?: string | null; etiquetas?: Etiqueta[]; contacto: string; telefono: string | null; cliente: string | null; total: number; entrantes: number; ultimo: { texto: string; direccion: "entrante" | "saliente"; created_at: string } }
interface Ficha { cliente: string | null; proximas: { inicio: string; profesional: string; estado: string }[]; ultima?: { inicio: string; profesional: string; estado: string } | null; interesado: { tema: string; primeraVez: string; origen: string | null; mensajes: number } | null }
interface Msg { id: string; direccion: "entrante" | "saliente"; tipo: string; texto: string; created_at: string }

const telefonoBonito = (t: string | null) => { if (!t) return "Sin número"; const d = t.replace(/\D/g, ""); return d.startsWith("56") && d.length === 11 ? `+56 ${d[2]} ${d.slice(3, 7)} ${d.slice(7)}` : `+${d}`; };
// Nombre que se muestra: el cliente registrado, o el usuario de Instagram, o el teléfono.
const nombreConv = (c: Conv) => c.cliente ?? (c.canal === "instagram" ? (c.usuario ?? "Usuario de Instagram") : telefonoBonito(c.telefono));
const contactoConv = (c: Conv) => (c.canal === "instagram" ? (c.usuario ?? "Instagram") : telefonoBonito(c.telefono));
const hora = (iso: string) => new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const cuando = (inicio: string) => { const [d, h] = inicio.split("T"); const [y, m, dd] = d.split("-").map(Number); return `${new Date(Date.UTC(y, m - 1, dd, 12)).toLocaleDateString("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })} a las ${h}`; };
const TEMAS_FICHA: Record<string, string> = { curso: "el curso", barberia: "la barbería", otro: "información general" };
const VENTANA_MS = 24 * 3600000; // WhatsApp e Instagram solo dejan responder hasta 24 h después del último mensaje del cliente
const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const hace = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`; };

export default function WhatsappChatsPage() {
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("conversaciones");
  const [hayMas, setHayMas] = useState(false);
  const [trayendo, setTrayendo] = useState(false);
  const todo = useRef(false); // ya pidió ver todo: los refrescos siguen trayendo todo
  const [tieneCurso, setTieneCurso] = useState(false);
  const [respuestas, setRespuestas] = useState<{ titulo: string; respuesta: string }[]>([]);
  const [verRespuestas, setVerRespuestas] = useState(false);
  const [canalFiltro, setCanalFiltro] = useState<"todos" | "whatsapp" | "instagram">("todos");
  const [buscar, setBuscar] = useState("");
  const [verAjustes, setVerAjustes] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [comprension, setComprension] = useState<boolean | null>(null);
  const [cerebro, setCerebro] = useState<boolean | null>(null);
  const [seguimiento, setSeguimiento] = useState<boolean | null>(null);
  const [seguimientoCurso, setSeguimientoCurso] = useState<boolean | null>(null);
  const [iaAgotada, setIaAgotada] = useState(false);
  const [dias, setDias] = useState(14);
  const [error, setError] = useState("");
  const [elegida, setElegida] = useState<Conv | null>(null);
  const [mensajes, setMensajes] = useState<Msg[]>([]);
  const archivoRef = useRef<HTMLInputElement>(null);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [guardando, setGuardando] = useState(false);
  const hilo = useRef<HTMLDivElement>(null);
  const abierta = useRef<string | null>(null);
  abierta.current = elegida?.contacto ?? null;
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [nuevo, setNuevo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [revision, setRevision] = useState<{ resumen: string; estado: string; alertas: string[] } | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [grande, setGrande] = useState(false);
  const [pausando, setPausando] = useState(false);
  const [aprendiendo, setAprendiendo] = useState<{ id: string; falta: string; texto: string; paso: "pensando" | "revisar" | "guardando" | "listo"; tema: string; respuesta: string; frases: string; error: string } | null>(null);
  // La lista se refresca sola: la conversación abierta se lee siempre desde ahí.
  const enFiltro = (c: Conv, f: Filtro) => (f === "confuso" ? !!c.etiquetas?.includes("confuso") : pasaFiltro(c, f));
  const cuenta = (f: Filtro) => (convs ?? []).filter((c) => enFiltro(c, f) && (canalFiltro === "todos" || (c.canal ?? "whatsapp") === canalFiltro)).length;
  const vigente = convs?.find((c) => c.contacto === elegida?.contacto) ?? elegida;
  const esperaAhora = vigente?.etiquetas?.includes("persona") ? vigente.espera ?? null : null;
  const ultimoCliente = [...mensajes].reverse().find((m) => m.direccion === "entrante")?.created_at ?? vigente?.ultimoCliente ?? null;
  const puedeEscribir = !ultimoCliente || Date.now() - Date.parse(ultimoCliente) < VENTANA_MS;
  const pausadoAhora = mensajes.length ? estaPausado([...mensajes].reverse()) : !!elegida?.pausado;

  const verTodos = () => { setElegida(null); setFiltro("conversaciones"); setCanalFiltro("todos"); setBuscar(""); };

  const cargar = useCallback(async () => {
    const r = await fetch(`/api/agente/chats${todo.current ? "?todo=1" : ""}`, { cache: "no-store" }); const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "No se pudo cargar"); return; }
    setError(""); setConvs(j.conversaciones ?? []); setResumen(j.resumen ?? null); setRegistrando(!!j.registrando); setComprension(j.comprension ?? null); setCerebro(j.cerebro ?? null); if (j.registrando === false) setVerAjustes(true); setSeguimiento(j.seguimiento ?? null); setSeguimientoCurso(j.seguimientoCurso ?? null); setIaAgotada(j.iaAgotada === true); setDias(j.dias ?? 14); setHayMas(j.hayMas === true); setTieneCurso(j.tieneCurso === true);
  }, []);
  const traerTodo = useCallback(async () => { if (todo.current) return; todo.current = true; setTrayendo(true); await cargar(); setTrayendo(false); }, [cargar]);
  // Al buscar a alguien se revisan también los chats más antiguos.
  useEffect(() => { if (buscar.trim().length >= 3 && hayMas) traerTodo(); }, [buscar, hayMas, traerTodo]);
  const cargarHilo = useCallback(async (c: Conv) => {
    const r = await fetch(`/api/agente/chats?contacto=${c.contacto}`, { cache: "no-store" }); const j = await r.json().catch(() => ({}));
    if (r.ok && abierta.current === c.contacto) { setMensajes(j.mensajes ?? []); setFicha(j.ficha ?? null); setRespuestas(j.respuestas ?? []); } // si ya abrió otra, esta respuesta llegó tarde
  }, []);

  useEffect(() => { cargar(); const t = setInterval(() => { if (!document.hidden) cargar(); }, 15000); return () => clearInterval(t); }, [cargar]);
  useEffect(() => { if (!elegida) return; cargarHilo(elegida); const t = setInterval(() => { if (!document.hidden) cargarHilo(elegida); }, 10000); return () => clearInterval(t); }, [elegida, cargarHilo]);
  useEffect(() => { const el = hilo.current; if (el) el.scrollTop = el.scrollHeight; }, [mensajes]);

  useEffect(() => { setMensajes([]); setRevision(null); setAviso(""); setNuevo(""); setFicha(null); setAprendiendo(null); setVerRespuestas(false); }, [elegida?.contacto]);
  const [accion, setAccion] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ contacto: string; texto: string; ok: boolean } | null>(null);
  async function ejecutar(c: Conv, tipo: "cerrar" | "redisparar") {
    setAccion(c.contacto); setResultado(null);
    const r = await fetch(`/api/agente/chats/${tipo}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(tipo === "cerrar" ? { contacto: c.contacto } : { cita: c.porConfirmar }) });
    const j = await r.json().catch(() => ({})); setAccion(null);
    setResultado({ contacto: c.contacto, ok: r.ok, texto: r.ok ? (tipo === "cerrar" ? "Caso cerrado" : "Confirmación reenviada") : (j.error ?? "No se pudo") });
    if (r.ok) { await cargar(); if (elegida?.contacto === c.contacto) cargarHilo(c); }
  }
  async function enviar() {
    if (!elegida || !nuevo.trim()) return;
    setEnviando(true); setAviso("");
    const r = await fetch("/api/agente/chats/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto: elegida.contacto, texto: nuevo }) });
    const j = await r.json().catch(() => ({})); setEnviando(false);
    if (!r.ok) { setAviso(j.error ?? "No se pudo enviar"); return; }
    setNuevo(""); cargarHilo(elegida); cargar();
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
  async function enviarImagen(f: File | undefined) {
    if (!elegida || !f) return;
    setEnviando(true); setAviso("");
    try {
      const img = await achicar(f);
      const fd = new FormData(); fd.append("contacto", elegida.contacto); fd.append("archivo", img); if (nuevo.trim()) fd.append("texto", nuevo.trim());
      const r = await fetch("/api/agente/chats/enviar-imagen", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setAviso(j.error ?? "No se pudo enviar la imagen"); return; }
      setNuevo(""); cargarHilo(elegida);
    } catch (e: any) { setAviso(e?.message ?? "No se pudo enviar la imagen"); }
    finally { setEnviando(false); if (archivoRef.current) archivoRef.current.value = ""; }
  }
  async function enviarMalla() {
    if (!elegida) return;
    setEnviando(true); setAviso("");
    try {
      const r = await fetch("/api/agente/chats/enviar-malla", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto: elegida.contacto }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setAviso(j.error ?? "No se pudo enviar la malla"); return; }
      cargarHilo(elegida);
    } catch { setAviso("No se pudo enviar la malla"); }
    finally { setEnviando(false); }
  }
  async function pausar(pausar: boolean) {
    if (!elegida) return;
    setPausando(true); setAviso("");
    const r = await fetch("/api/agente/chats/pausa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto: elegida.contacto, pausar }) });
    const j = await r.json().catch(() => ({})); setPausando(false);
    if (!r.ok) { setAviso(j.error ?? "No se pudo cambiar"); return; }
    await cargarHilo(elegida); cargar();
  }
  async function aprenderDe(m: Msg, texto: string) {
    const i = mensajes.findIndex((x) => x.id === m.id);
    const antes = [...mensajes.slice(0, i)].reverse().find((x) => x.direccion === "entrante" && !esMarcaPausa(x.texto));
    const falta = (antes?.texto ?? "").slice(0, 500) || "Consulta del cliente";
    const base = { id: m.id, falta, texto, tema: "", respuesta: "", frases: "", error: "" };
    setAprendiendo({ ...base, paso: "pensando" });
    const r = await fetch("/api/agente/chats/aprender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "proponer", contacto: elegida!.contacto, falta, texto }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setAprendiendo({ ...base, paso: "revisar", error: j.error ?? "No se pudo preparar" }); return; }
    setAprendiendo({ ...base, paso: "revisar", tema: j.tema, respuesta: j.respuesta, frases: (j.claves as string[]).join(", ") });
  }
  async function guardarAprendido() {
    if (!aprendiendo) return;
    const a = aprendiendo; setAprendiendo({ ...a, paso: "guardando", error: "" });
    const r = await fetch("/api/agente/chats/aprender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "guardar", tema: a.tema, respuesta: a.respuesta, claves: a.frases.split(",") }) });
    const j = await r.json().catch(() => ({}));
    setAprendiendo(r.ok ? { ...a, paso: "listo" } : { ...a, paso: "revisar", error: j.error ?? "No se pudo guardar" });
  }
  async function revisar() {
    if (!elegida) return;
    setRevisando(true); setAviso("");
    const r = await fetch("/api/agente/chats/revisar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto: elegida.contacto }) });
    const j = await r.json().catch(() => ({})); setRevisando(false);
    if (!r.ok) { setAviso(j.error ?? "No se pudo revisar"); return; }
    setRevision(j);
    if (j.respuesta && !nuevo.trim()) setNuevo(j.respuesta);
  }
  async function corregir() {
    if (!nuevo.trim()) return;
    setCorrigiendo(true); setAviso("");
    const r = await fetch("/api/agente/chats/revisar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: nuevo }) });
    const j = await r.json().catch(() => ({})); setCorrigiendo(false);
    if (!r.ok) { setAviso(j.error ?? "No se pudo corregir"); return; }
    setNuevo(j.texto);
  }
  async function alternar() {
    setGuardando(true);
    const r = await fetch("/api/agente/chats", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrar: !registrando }) });
    const j = await r.json().catch(() => ({})); setGuardando(false);
    if (!r.ok) { setError(j.error ?? "No se pudo cambiar"); return; }
    setRegistrando(!!j.registrando); cargar();
  }

  async function alternarCerebro() {
    setGuardando(true);
    const r = await fetch("/api/agente/chats", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cerebro: !cerebro }) });
    const j = await r.json().catch(() => ({})); setGuardando(false);
    if (!r.ok) { setError(j.error ?? "No se pudo cambiar"); return; }
    setCerebro(!!j.cerebro);
  }

  async function alternarSeguimientoCurso() {
    setGuardando(true);
    const r = await fetch("/api/agente/chats", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seguimientoCurso: !seguimientoCurso }) });
    const j = await r.json().catch(() => ({})); setGuardando(false);
    if (!r.ok) { setError(j.error ?? "No se pudo cambiar"); return; }
    setSeguimientoCurso(!!j.seguimientoCurso);
  }

  async function alternarSeguimiento() {
    setGuardando(true);
    const r = await fetch("/api/agente/chats", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seguimiento: !seguimiento }) });
    const j = await r.json().catch(() => ({})); setGuardando(false);
    if (!r.ok) { setError(j.error ?? "No se pudo cambiar"); return; }
    setSeguimiento(!!j.seguimiento);
  }

  async function alternarComprension() {
    setGuardando(true);
    const r = await fetch("/api/agente/chats", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ comprension: !comprension }) });
    const j = await r.json().catch(() => ({})); setGuardando(false);
    if (!r.ok) { setError(j.error ?? "No se pudo cambiar"); return; }
    setComprension(!!j.comprension);
  }

  const visibles = ordenarBandeja(convs ?? []).filter((c) => (!buscar.trim() || sinTildes(nombreConv(c)).includes(sinTildes(buscar.trim())) || (/\d{3}/.test(buscar) && (c.telefono ?? "").includes(buscar.replace(/\D/g, "")))) && (!!buscar.trim() || enFiltro(c, filtro)) && (canalFiltro === "todos" || (c.canal ?? "whatsapp") === canalFiltro));
  const filaConv = (c: Conv) => (
      <div key={c.contacto}>
      <button onClick={() => setElegida(c)} className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${elegida?.contacto === c.contacto ? "border-brand-blue bg-brand-blue/5" : "border-gray-100 hover:border-brand-blue/40 dark:border-white/10"}`}>
        <div className="flex items-baseline justify-between gap-2"><span className="flex min-w-0 items-center gap-1.5"><CanalIcono canal={c.canal ?? "whatsapp"} className="h-4 w-4 flex-shrink-0" /><span className="truncate text-sm font-semibold text-brand-dark">{nombreConv(c)}</span></span><span className="flex-shrink-0 text-[11px] text-brand-gray">{hace(c.ultimo.created_at)}</span></div>
        {c.cliente && <p className="text-[11px] text-brand-gray">{contactoConv(c)}</p>}
        {c.etiquetas?.includes("persona") && c.espera
          ? <p className="mt-0.5 line-clamp-2 text-xs text-brand-dark">{c.espera.urgente ? "🚨 " : ""}{c.espera.motivo}</p>
          : <p className="mt-0.5 truncate text-xs text-brand-gray">{c.ultimo.direccion === "saliente" ? "🤖 " : ""}{c.ultimo.texto}</p>}
        {(c.publicidad || c.tema || (c.etiquetas && c.etiquetas.length > 0)) && <div className="mt-1 flex flex-wrap gap-1">{c.caliente && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">🔥 Quiere su cupo</span>}{(() => { const h = horasParaRetomar(c); return h === null ? null : <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${h > 0 ? "bg-amber-100 text-amber-900" : "bg-gray-100 text-brand-gray"}`}>{h > 0 ? `Escríbele: quedan ${h} h` : "Quedó sin seguimiento"}</span>; })()}{c.publicidad && <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800"><Megaphone className="h-3 w-3 flex-shrink-0" /><span className="truncate">{c.publicidad.tipo === "anuncio" ? "Anuncio" : "Publicación"}</span></span>}{c.tema && !c.caliente && tieneCurso && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-brand-gray">{c.tema === "curso" ? "Curso" : "Cita"}</span>}{ETIQUETAS.filter((e) => c.etiquetas?.includes(e.clave) && (e.clave === "persona" || e.clave === "confuso")).map((e) => <span key={e.clave} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${e.color}`}>{e.clave === "persona" && c.espera ? `Te espera ${hace(c.espera.desde)}` : e.corto}</span>)}</div>}
      </button>
      {(c.porConfirmar || c.etiquetas?.includes("persona")) && (
        <div className="flex flex-wrap justify-end gap-2 px-1 pt-1">
          {c.porConfirmar && <button disabled={accion === c.contacto} onClick={() => ejecutar(c, "redisparar")} className="rounded-lg border border-brand-blue/40 px-3 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/5 disabled:opacity-50">Re-disparar</button>}
          {c.etiquetas?.includes("persona") && <button disabled={accion === c.contacto} onClick={() => ejecutar(c, "cerrar")} className="rounded-lg border border-gray-200 px-3 py-1 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50">Cerrar caso</button>}
        </div>
      )}
      {resultado?.contacto === c.contacto && <p role="status" className={`px-2 pt-1 text-right text-xs ${resultado.ok ? "text-emerald-700" : "text-red-600"}`}>{resultado.texto}</p>}
      </div>
  );

  return (
    <div className="space-y-4">
      <section className={`${elegida ? "hidden lg:block" : ""} relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1f2e] via-[#12323a] to-[#1d4d4a] px-5 py-5 text-white shadow-sm sm:px-7`}>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/80"><CanalIcono canal="whatsapp" className="h-3.5 w-3.5" /><CanalIcono canal="instagram" className="h-3.5 w-3.5" />WhatsApp e Instagram</span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Mensajes</h1>
            <p className="mt-1 text-sm text-white/70">{resumen ? (resumen.persona > 0 ? <><b className="text-white">{resumen.persona === 1 ? "1 persona espera" : `${resumen.persona} personas esperan`} tu respuesta.</b> Lo demás lo lleva el agente.</> : "Nadie te espera. El agente lleva todo.") : `Se borran solas a los ${dias} días.`}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setVerAjustes((v) => !v)} aria-expanded={verAjustes} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/20"><Settings2 className="h-4 w-4" />Ajustes</button>
            <button onClick={cargar} title="Actualizar" aria-label="Actualizar" className="rounded-full bg-white/10 p-2.5 text-white/80 hover:bg-white/20"><RefreshCw className="h-4 w-4" /></button>
          </div>
        </div>
        {verAjustes && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Interruptor titulo="Guardar chats" nota={registrando ? "Encendido" : "Apagado"} activo={registrando} onClick={alternar} disabled={guardando} />
            {cerebro !== null && <Interruptor titulo="Agente inteligente" nota={cerebro ? "Encendido" : "Apagado"} activo={cerebro} onClick={alternarCerebro} disabled={guardando} />}
            {seguimiento !== null && <Interruptor titulo="Recordar reserva" nota={seguimiento ? "A quien no terminó" : "Apagado"} activo={seguimiento} onClick={alternarSeguimiento} disabled={guardando} />}
            {seguimientoCurso !== null && <Interruptor titulo="Recordar curso" nota={seguimientoCurso ? "Una vez por persona" : "Apagado"} activo={seguimientoCurso} onClick={alternarSeguimientoCurso} disabled={guardando} />}
            {comprension !== null && !cerebro && <Interruptor titulo="Entender antes" nota={comprension ? "Máx. 2 preguntas" : "Apagado"} activo={comprension} onClick={alternarComprension} disabled={guardando} />}
          </div>
        )}
        {!registrando && <p className="mt-3 text-xs text-white/70">Al encenderlo se guardan los mensajes desde ese momento. Los clientes deberían saber que los atiende un asistente y que la conversación se guarda.</p>}

        {resumen && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
            <span>Hoy: confirmaciones <b className="text-white">{resumen.confirmacionesEnviadas}</b> · confirmadas <b className="text-white">{resumen.confirmadas}</b> · canceladas <b className="text-white">{resumen.canceladas}</b></span>
            {resumen.salud && <span>Nuevos <b className="text-white">{resumen.salud.clientesNuevos}</b> · reservas del agente <b className="text-white">{resumen.salud.reservasAgente}</b></span>}
            {resumen.salud && (resumen.salud.mensajesFallidos + resumen.salud.enviosFallidos === 0 ? <span className="text-emerald-300">● sin fallas</span> : <span className="font-semibold text-red-300">{resumen.salud.mensajesFallidos} sin procesar, {resumen.salud.enviosFallidos} envíos fallidos</span>)}
            {resumen.salud?.ultimoEntrante && <span className="hidden sm:inline">último mensaje {hace(resumen.salud.ultimoEntrante)}</span>}
          </div>
        )}
      </section>
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {iaAgotada && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>La IA llegó a su tope del mes.</b> El agente responde solo con reglas fijas y te deriva más mensajes. Vuelve sola el día 1.</div>}
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className={`min-w-0 ${elegida ? "hidden lg:block" : ""}`}>
          <Panel title="Conversaciones" subtitle={convs ? `Últimos ${dias} días${filtro === "conversaciones" && cuenta("confirmaciones") > 0 ? `. ${cuenta("confirmaciones")} que solo confirmaron quedan aparte` : ""}` : "Cargando…"}>
            {convs && (
              <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar conversaciones">
                {FILTROS.filter((f) => ["persona", "conversaciones", "publicidad"].includes(f.clave) || (f.clave === "curso" ? tieneCurso : f.clave === "cita" ? tieneCurso : cuenta(f.clave) > 0)).map((f) => { const n = cuenta(f.clave), rojo = f.clave === "persona" && n > 0; return (
                  <button key={f.clave} onClick={() => setFiltro(f.clave)} aria-pressed={filtro === f.clave} className={`flex-shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${filtro === f.clave ? (rojo ? "border-red-600 bg-red-600 text-white" : "border-brand-blue bg-brand-blue text-white") : rojo ? "border-red-200 bg-red-50 text-red-700" : "border-gray-200 text-brand-gray"}`}>{f.titulo} {n}</button>
                ); })}
              </div>
            )}
            {convs && convs.some((c) => c.canal === "instagram") && (
              <div className="mb-2 flex gap-1.5" role="group" aria-label="Filtrar por canal">
                {([["todos", "Todos"], ["whatsapp", "WhatsApp"], ["instagram", "Instagram"]] as const).map(([k, t]) => (
                  <button key={k} onClick={() => setCanalFiltro(k)} aria-pressed={canalFiltro === k} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${canalFiltro === k ? "border-brand-blue bg-brand-blue/10 text-brand-blue" : "border-gray-200 text-brand-gray"}`}>{k !== "todos" && <CanalIcono canal={k} className="h-3.5 w-3.5" />}{t}</button>
                ))}
              </div>
            )}
            {convs && convs.length > 5 && (
              <label className="mb-2 flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2"><Search className="h-4 w-4 text-brand-gray" /><input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={trayendo ? "Buscando en todos los chats…" : "Buscar por nombre o número"} aria-label="Buscar conversación" className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm" /></label>
            )}
            {convs && convs.length === 0 && <p className="py-6 text-center text-sm text-brand-gray">Todavía no hay conversaciones guardadas.</p>}
            <div className="-mx-2 max-h-[60vh] space-y-1 overflow-y-auto px-2">
              {convs && convs.length > 0 && !buscar.trim() && cuenta(filtro) === 0 && <p className="py-6 text-center text-sm text-brand-gray">{filtro === "persona" ? "Nadie te está esperando 🎉" : filtro === "publicidad" ? "Todavía no llega nadie por un anuncio. Se marcan solos cuando tocan un anuncio de Meta que abre el WhatsApp del agente." : "No hay ninguna."}</p>}
              {filtro === "publicidad" && !buscar.trim()
                ? agruparPorAnuncio(visibles).map((g) => <div key={g.clave} className="space-y-1 pb-2"><p className="flex items-center gap-1.5 px-1 pt-2 text-xs font-semibold text-violet-800"><Megaphone className="h-3.5 w-3.5 flex-shrink-0" /><span className="min-w-0 truncate">{g.nombre}</span><span className="flex-shrink-0 text-brand-gray">{g.personas.length} {g.personas.length === 1 ? "persona" : "personas"}</span></p>{g.personas.map(filaConv)}</div>)
                : visibles.map(filaConv)}
              {hayMas && <button onClick={traerTodo} disabled={trayendo} className="w-full rounded-xl py-3 text-center text-xs font-semibold text-brand-blue disabled:opacity-50">{trayendo ? "Cargando…" : "Ver conversaciones más antiguas"}</button>}
            </div>
          </Panel>
        </div>

        <div className={`min-w-0 ${elegida ? "" : "hidden lg:block"}`}>
          <Panel title={elegida ? nombreConv(elegida) : "Conversación"} subtitle={elegida ? (elegida.canal === "instagram" ? `Instagram · ${contactoConv(elegida)}` : `WhatsApp · ${telefonoBonito(elegida.telefono)}`) : "Elige una conversación para verla"}>
            {!elegida && <div className="flex flex-col items-center gap-2 py-12 text-brand-gray"><MessageCircle className="h-8 w-8" /><p className="text-sm">Elige una conversación de la lista</p></div>}
            {elegida && (
              <div>
                <div className="mb-2 flex flex-wrap gap-2">
                  <button onClick={() => setElegida(null)} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-brand-dark hover:border-brand-blue/50 dark:border-white/10"><ArrowLeft className="h-4 w-4" />Volver</button>
                  <button onClick={verTodos} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-brand-dark hover:border-brand-blue/50 dark:border-white/10"><MessageCircle className="h-4 w-4" />Todos los mensajes</button>
                </div>
                {vigente?.publicidad && <p className="mb-2 flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900"><Megaphone className="mt-0.5 h-4 w-4 flex-shrink-0" /><span>Vino por {vigente.publicidad.tipo === "anuncio" ? "el anuncio" : "la publicación"} <b>{vigente.publicidad.nombre}</b> · {hora(vigente.publicidad.llegada)}</span></p>}
                {ficha && (
                  <div className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark dark:border-white/10 dark:bg-transparent">
                    {!ficha.cliente && <p className="font-semibold">Aún no es cliente registrado</p>}
                    {ficha.proximas.length > 0
                      ? <ul className="mt-1 space-y-0.5">{ficha.proximas.map((p, i) => <li key={i}>📅 <b>{cuando(p.inicio)}</b> con <b>{p.profesional}</b> <span className="text-xs text-brand-gray">({p.estado})</span></li>)}</ul>
                      : <p className="text-brand-gray">📅 Sin próxima hora{ficha.ultima && <> · última visita: <b className="text-brand-dark">{cuando(ficha.ultima.inicio)}</b> con <b className="text-brand-dark">{ficha.ultima.profesional}</b> <span className="text-xs">({ficha.ultima.estado})</span></>}</p>}
                    <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold text-brand-blue">De dónde llegó</summary><p className="mt-1 text-xs text-brand-gray">{ficha.interesado ? `Escribió por primera vez ${hora(ficha.interesado.primeraVez)} · consultó por ${TEMAS_FICHA[ficha.interesado.tema] ?? ficha.interesado.tema}` : "Sin registro de primer contacto"} · {ficha.interesado?.origen ? <b className="text-brand-dark">Viene de: {ficha.interesado.origen}</b> : "Origen: no viene de un anuncio detectado"}</p></details>
                  </div>
                )}
                {esperaAhora && (
                  <div className="mb-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                    <p><b>Te necesita:</b> {esperaAhora.motivo}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {puedeEscribir && <button onClick={revisar} disabled={revisando} className="inline-flex items-center gap-1 rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><Sparkles className="h-3.5 w-3.5" />{revisando ? "Escribiendo…" : "Escribir respuesta con IA"}</button>}
                      <button onClick={() => ejecutar(elegida, "cerrar")} disabled={accion === elegida.contacto} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-dark disabled:opacity-50"><CheckCheck className="h-3.5 w-3.5" />Ya está resuelto</button>
                    </div>
                  </div>
                )}
                {pausadoAhora && <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"><b>Agente pausado en este chat.</b> No responde nada a este cliente. Si manda una imagen, te llega aquí y se le acusa recibo.</div>}
                <div className="mb-2 flex flex-wrap justify-end gap-2"><button onClick={() => pausar(!pausadoAhora)} disabled={pausando} className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${pausadoAhora ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-amber-300 text-amber-800 hover:bg-amber-50"}`}>{pausadoAhora ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}{pausando ? "…" : pausadoAhora ? "Reanudar agente" : "Pausar agente"}</button><button onClick={revisar} disabled={revisando} className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50"><Sparkles className="h-3.5 w-3.5" />{revisando ? "Revisando…" : "Revisar con IA"}</button></div>
                {revision && (
                  <div className={`mb-2 rounded-xl border px-3 py-2 text-sm ${revision.estado === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : revision.estado === "urgente" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                    <p className="font-semibold">{revision.estado === "ok" ? "Todo bien" : revision.estado === "urgente" ? "Urgente" : "Revisar"}</p>
                    <p className="mt-0.5">{revision.resumen}</p>
                    {revision.alertas.length > 0 && <ul className="mt-1 list-disc pl-5">{revision.alertas.map((a, i) => <li key={i}>{a}</li>)}</ul>}
                  </div>
                )}
                <div ref={hilo} className="max-h-[45vh] space-y-2 overflow-y-auto rounded-xl bg-gray-50 p-3 dark:bg-black/20">
                  {mensajes.map((m, i) => {
                    const agente = m.direccion === "saliente";
                    const manual = agente && m.texto.startsWith("[manual] ");
                    const opciones = opcionesEnviadas(m), texto = manual ? m.texto.slice(9) : opciones ? opciones.cuerpo : textoTocado(mensajes, i);
                    if (m.texto === "[pausa]" || m.texto === "[reanuda]") return <p key={m.id} className="text-center text-[11px] text-brand-gray">{m.texto === "[pausa]" ? "Agente pausado" : "Agente reanudado"} · {hora(m.created_at)}</p>;
                    if (m.texto === "[cerrado]") return <p key={m.id} className="text-center text-[11px] text-brand-gray">Caso cerrado · {hora(m.created_at)}</p>;
                    return (
                      <div key={m.id} className={`flex ${agente ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm shadow-sm ${agente ? "bg-brand-blue text-white" : "bg-white text-brand-dark dark:bg-brand-white"}`}>
                          <div className={`mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide ${agente ? "text-white/70" : "text-brand-gray"}`}>{agente ? <Bot className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}{agente ? (manual ? "Tú" : m.tipo === "plantilla" ? "Confirmación" : "Agente") : "Cliente"}{m.tipo === "boton" ? " · tocó" : ""}{m.tipo === "imagen" || m.tipo === "documento" ? <ImagenIcono className="h-3 w-3" /> : null}</div>
                          {(() => { const f = !agente ? medioDeTexto(texto) : null; if (!f) return texto.split(/(\*[^*\n]+\*)/).map((t, k) => (/^\*[^*\n]+\*$/.test(t) ? <b key={k}>{t.slice(1, -1)}</b> : t)); const u = `/api/agente/chats/medio?id=${f.id}`; return f.tipo === "imagen" ? <a href={u} target="_blank" rel="noreferrer" className="block"><img src={u} alt="Imagen del cliente" className="max-h-72 rounded-lg" loading="lazy" /><span className="mt-1 block text-[11px] underline">Abrir imagen grande</span></a> : <a href={u} target="_blank" rel="noreferrer" className="underline">Abrir documento</a>; })()}
                          {opciones && <div className="mt-2 flex flex-wrap gap-1">{opciones.opciones.map((o, k) => <span key={k} className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">{o}</span>)}</div>}
                          <div className={`mt-1 text-right text-[10px] ${agente ? "text-white/60" : "text-brand-gray"}`}>{hora(m.created_at)}</div>
                          {manual && <button onClick={() => aprenderDe(m, texto)} disabled={aprendiendo?.id === m.id && aprendiendo.paso !== "listo"} className="mt-1 inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/25"><GraduationCap className="h-3 w-3" />Aprender de esta respuesta</button>}
                          {aprendiendo?.id === m.id && (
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
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="-mx-1 bg-white px-1 pb-1 pt-1 dark:bg-brand-white">
                {aviso && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{aviso}</p>}
                {!puedeEscribir ? (
                  <div className="mt-2 rounded-xl border border-gray-200 px-3 py-3 text-sm text-brand-dark">
                    Pasaron más de 24 horas desde su último mensaje: ya no se le puede responder desde aquí.
                    {elegida.canal !== "instagram" && elegida.telefono && <a href={`https://wa.me/${elegida.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="mt-2 flex w-fit items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold hover:border-brand-blue/50"><ExternalLink className="h-3.5 w-3.5" />Escribirle desde mi WhatsApp</a>}
                  </div>
                ) : (
                <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="mt-2 space-y-2">
                  {verRespuestas && (
                    <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-gray-200 p-2">
                      <p className="px-1 text-[11px] text-brand-gray">Toca una para ponerla en el mensaje. Puedes cambiarla antes de enviar.</p>
                      {respuestas.map((x, k) => <button key={k} type="button" onClick={() => { setNuevo((t) => (t.trim() ? `${t.trimEnd()}\n\n${x.respuesta}` : x.respuesta).slice(0, 1000)); setVerRespuestas(false); }} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-brand-blue/5"><span className="block text-xs font-semibold text-brand-dark">{x.titulo}</span><span className="block truncate text-xs text-brand-gray">{x.respuesta}</span></button>)}
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                  <textarea value={nuevo} onChange={(e) => setNuevo(e.target.value)} maxLength={1000} rows={grande ? 14 : 3} placeholder="Escribir un mensaje manual…" className="min-h-[4.5rem] min-w-0 flex-1 resize-y rounded-xl border border-gray-200 px-3 py-2 text-base sm:text-sm" />
                  <button type="submit" disabled={enviando || !nuevo.trim()} className="inline-flex items-center gap-1 rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send className="h-4 w-4" />{enviando ? "…" : "Enviar"}</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                  <input ref={archivoRef} type="file" accept="image/*" className="hidden" onChange={(e) => enviarImagen(e.target.files?.[0])} />
                  <button type="button" onClick={() => archivoRef.current?.click()} disabled={enviando} className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50"><Paperclip className="h-3.5 w-3.5" />Enviar imagen</button>
                  {respuestas.length > 0 && <button type="button" onClick={() => setVerRespuestas((v) => !v)} aria-expanded={verRespuestas} className="inline-flex items-center justify-center gap-1 rounded-xl border border-brand-blue/40 px-3 py-1.5 text-xs font-semibold text-brand-blue">Respuestas guardadas</button>}
                  {tieneCurso && <button type="button" onClick={enviarMalla} disabled={enviando} className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50">📄 Enviar malla (PDF)</button>}
                  <button type="button" onClick={corregir} disabled={corrigiendo || !nuevo.trim()} className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50"><Sparkles className="h-3.5 w-3.5" />{corrigiendo ? "Corrigiendo…" : "Revisar ortografía"}</button>
                  <button type="button" onClick={() => setGrande((g) => !g)} className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand-blue/50">{grande ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}{grande ? "Achicar caja" : "Agrandar caja"}</button>
                  </div>
                </form>
                )}
                <p className="mt-1 text-[11px] text-brand-gray">{pausadoAhora ? "El agente está pausado en este chat." : "El agente puede seguir respondiéndole."}</p>
                </div>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <details className="group">
        <summary className="cursor-pointer select-none rounded-2xl border border-gray-100 bg-white px-4 py-3 text-sm font-semibold text-brand-dark">Probar y enseñarle al agente</summary>
        <div className="mt-3 space-y-4">
      {cerebro !== null && <ProbarAgente />}

      <AprenderPanel
        nombre={(contacto) => { const c = convs?.find((x) => x.contacto === contacto); return c ? nombreConv(c) : null; }}
        onVer={(contacto) => { const c = convs?.find((x) => x.contacto === contacto); if (c) { setFiltro("todas"); setElegida(c); setTimeout(() => hilo.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300); } }}
      />
        </div>
      </details>
    </div>
  );
}

function Interruptor({ titulo, nota, activo, onClick, disabled }: { titulo: string; nota: string; activo: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} role="switch" aria-checked={activo} className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 text-left hover:bg-white/15 disabled:opacity-50">
      <span><span className="block text-sm font-semibold leading-tight">{titulo}</span><span className="block text-[11px] text-white/60">{nota}</span></span>
      <span className={`relative h-6 w-11 rounded-full transition ${activo ? "bg-emerald-400" : "bg-white/25"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${activo ? "left-[22px]" : "left-0.5"}`} /></span>
    </button>
  );
}
