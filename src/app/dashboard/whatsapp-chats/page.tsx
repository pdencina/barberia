"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, RefreshCw, Search, Settings2, Megaphone } from "lucide-react";
import { CanalIcono } from "@/components/canal-icono";
import { agruparPorAnuncio, ESTADOS, ordenarBandeja, ordenarPor, ORDENES, pasaEstado, pasaFiltro, type EstadoBandeja, type FiltroBandeja, type OrdenBandeja } from "@/lib/agente/bandeja";
import { conservar, nuevoPendiente, type Pendiente } from "@/lib/agente/bandeja-vista";
import { useAuth } from "@/lib/auth-context";
import { cacheKey, readCache, writeCache } from "@/lib/swr-cache";
import { useTenant } from "@/lib/tenant-context";
import { useBackToClose } from "@/lib/use-back-to-close";
import { Panel } from "@/components/ui/premium";
import { AprenderPanel } from "@/components/whatsapp/aprender-panel";
import { ProbarAgente } from "@/components/whatsapp/probar-agente";
import { enviarJson, hace, nombreConv, sinTildes, type Conv, type Msg } from "@/components/whatsapp/bandeja/comun";
import { hiloGuardado, pedirHilo } from "@/components/whatsapp/bandeja/datos-hilo";
import { FilaConv } from "@/components/whatsapp/bandeja/fila";
import { Hilo } from "@/components/whatsapp/bandeja/hilo";

interface Resumen { conversaciones: number; persona: number; confuso: number; confirmacion: number; consulta: number; confirmacionesEnviadas: number; confirmadas: number; canceladas: number; salud: { clientesNuevos: number; reservasAgente: number; mensajesFallidos: number; enviosFallidos: number; ultimoEntrante: string | null } | null }
type Filtro = FiltroBandeja | "confuso";
const FILTROS: { clave: Filtro; titulo: string }[] = [
  { clave: "persona", titulo: "Te necesitan" }, { clave: "conversaciones", titulo: "Conversaciones" }, { clave: "publicidad", titulo: "Publicidad" }, { clave: "curso", titulo: "Curso" }, { clave: "cita", titulo: "Citas" },
  { clave: "confuso", titulo: "No entendidas" }, { clave: "confirmaciones", titulo: "Solo confirmaciones" },
];
interface Datos { conversaciones: Conv[]; resumen: Resumen | null; registrando: boolean; comprension: boolean | null; cerebro: boolean | null; seguimiento: boolean | null; seguimientoCurso: boolean | null; iaAgotada: boolean; dias: number; hayMas: boolean; tieneCurso: boolean; version: string }
type Ajuste = "registrando" | "comprension" | "cerebro" | "seguimiento" | "seguimientoCurso";

const URL_CHATS = "/api/agente/chats", FILAS_INICIALES = 40, CLAVE_ORDEN = "rb:mensajes:orden";
const CLASE_SELECT = "min-w-0 w-full rounded-xl border border-gray-200 bg-white px-2 py-2 text-base font-semibold text-brand-dark outline-none focus:border-brand-blue sm:text-xs dark:bg-transparent";
const enFiltro = (c: Conv, f: Filtro) => (f === "confuso" ? !!c.etiquetas?.includes("confuso") : pasaFiltro(c, f));
const enCelular = () => typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;

export default function WhatsappChatsPage() {
  const { user } = useAuth(), { tenant } = useTenant();
  // Lo último que se vio de esta persona en este negocio. Solo en memoria: se pierde al recargar o cerrar sesión.
  const base = user?.id && tenant?.id ? `${user.id}:${tenant.id}` : null, claveLista = cacheKey(["chats", base]);
  const [datos, setDatos] = useState<Datos | null>(() => readCache<Datos>(claveLista, undefined, "memory"));
  const [filtro, setFiltro] = useState<Filtro>("conversaciones");
  const [trayendo, setTrayendo] = useState(false), [actualizando, setActualizando] = useState(false);
  const todo = useRef(false); // ya pidió ver todo: los refrescos siguen trayendo todo
  const [canalFiltro, setCanalFiltro] = useState<"todos" | "whatsapp" | "instagram">("todos");
  const [buscar, setBuscar] = useState("");
  const [orden, setOrden] = useState<OrdenBandeja>("prioridad");
  const [estado, setEstado] = useState<EstadoBandeja>("todos");
  const [verAjustes, setVerAjustes] = useState(false);
  const [error, setError] = useState("");
  const [elegida, setElegida] = useState<Conv | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [minuto, setMinuto] = useState(0);
  const [tope, setTope] = useState(FILAS_INICIALES);
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [accion, setAccion] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ contacto: string; texto: string; ok: boolean } | null>(null);
  const borradores = useRef(new Map<string, string>()), chat = useRef<HTMLDivElement>(null), fondo = useRef<HTMLDivElement>(null);
  const version = useRef(datos?.version ?? ""), turno = useRef(0), aplicado = useRef(0);

  const convs = datos?.conversaciones ?? null, resumen = datos?.resumen ?? null, dias = datos?.dias ?? 14, tieneCurso = !!datos?.tieneCurso, hayMas = !!datos?.hayMas;
  const registrando = !!datos?.registrando, comprension = datos?.comprension ?? null, cerebro = datos?.cerebro ?? null, seguimiento = datos?.seguimiento ?? null, seguimientoCurso = datos?.seguimientoCurso ?? null;
  // La lista se refresca sola: la conversación abierta se lee siempre desde ahí.
  const vigente = convs?.find((c) => c.contacto === elegida?.contacto) ?? elegida;

  const cargar = useCallback(async () => {
    const n = ++turno.current;
    try {
      const r = await fetch(`${URL_CHATS}?v=${version.current}${todo.current ? "&todo=1" : ""}`, { cache: "no-store" }); const j = await r.json().catch(() => ({}));
      if (n < aplicado.current) return; // llegó tarde: ya se mostró una más nueva
      if (!r.ok) { setError(j.error ?? "No se pudo cargar"); return; }
      aplicado.current = n; setError("");
      if (j.igual) return;
      version.current = j.version ?? "";
      if (j.registrando === false) setVerAjustes(true);
      setDatos((a) => ({ conversaciones: conservar(a?.conversaciones ?? null, (j.conversaciones ?? []) as Conv[], (c) => c.contacto), resumen: j.resumen ?? null, registrando: !!j.registrando, comprension: j.comprension ?? null, cerebro: j.cerebro ?? null, seguimiento: j.seguimiento ?? null, seguimientoCurso: j.seguimientoCurso ?? null, iaAgotada: j.iaAgotada === true, dias: j.dias ?? 14, hayMas: j.hayMas === true, tieneCurso: j.tieneCurso === true, version: j.version ?? "" }));
    } catch { if (n >= aplicado.current) setError("Sin conexión. Se muestra lo último que se cargó."); }
  }, []);
  const traerTodo = useCallback(async () => { if (todo.current) return; todo.current = true; setTrayendo(true); await cargar(); setTrayendo(false); }, [cargar]);
  // Al buscar a alguien se revisan también los chats más antiguos.
  useEffect(() => { if (buscar.trim().length >= 3 && hayMas) traerTodo(); }, [buscar, hayMas, traerTodo]);
  useEffect(() => {
    let ocupado = false;
    const tic = async () => { if (document.hidden || ocupado) return; ocupado = true; await cargar(); ocupado = false; };
    tic(); const t = setInterval(tic, 15000), m = setInterval(() => setMinuto((x) => x + 1), 60000);
    document.addEventListener("visibilitychange", tic); // al volver a la app, al tiro
    return () => { clearInterval(t); clearInterval(m); document.removeEventListener("visibilitychange", tic); };
  }, [cargar]);
  useEffect(() => {
    const f = (e: Event) => { e.preventDefault(); (e as CustomEvent).detail.espera = cargar(); };
    window.addEventListener("rb:actualizar", f); return () => window.removeEventListener("rb:actualizar", f);
  }, [cargar]);
  useEffect(() => { if (datos) writeCache(claveLista, datos, "memory"); }, [datos, claveLista]);

  // El orden elegido se recuerda en este equipo; el filtro no, para que nunca queden mensajes escondidos sin querer.
  useEffect(() => { try { const o = localStorage.getItem(CLAVE_ORDEN); if (ORDENES.some((x) => x.clave === o)) setOrden(o as OrdenBandeja); } catch {} }, []);
  const elegirOrden = (o: OrdenBandeja) => { setOrden(o); try { localStorage.setItem(CLAVE_ORDEN, o); } catch {} };
  // «Más antiguos» tiene que incluir los que aún no se habían traído.
  useEffect(() => { if (orden === "antiguos" && hayMas) traerTodo(); }, [orden, hayMas, traerTodo]);

  const abrir = useCallback((c: Conv) => setElegida(c), []);
  const volver = useCallback(() => setElegida(null), []);
  const verTodos = () => { setElegida(null); setFiltro("conversaciones"); setCanalFiltro("todos"); setBuscar(""); setEstado("todos"); };
  // En el celular, «atrás» cierra la conversación en vez de sacar de Mensajes.
  useBackToClose(!!elegida && enCelular(), volver);

  // Adelanta la conversación donde se posa el cursor, y al entrar, las primeras que esperan respuesta.
  const espera = useRef<ReturnType<typeof setTimeout>>(), baseRef = useRef(base); baseRef.current = base;
  const anticipar = useCallback((c: Conv | null) => {
    clearTimeout(espera.current);
    if (c && !hiloGuardado(baseRef.current, c.contacto)) espera.current = setTimeout(() => { pedirHilo(baseRef.current, c.contacto); }, 120);
  }, []);
  const adelantado = useRef(false);
  useEffect(() => {
    if (adelantado.current || !base || !convs?.length) return; adelantado.current = true;
    const l = ordenarBandeja(convs).slice(0, 3).filter((c) => !hiloGuardado(base, c.contacto));
    (async () => { for (const c of l) await pedirHilo(base, c.contacto); })();
  }, [base, convs]);

  const ejecutar = useCallback(async (c: Conv, tipo: "cerrar" | "redisparar") => {
    setAccion(c.contacto); setResultado(null);
    const r = await enviarJson(`${URL_CHATS}/${tipo}`, tipo === "cerrar" ? { contacto: c.contacto } : { cita: c.porConfirmar }).catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {}; setAccion(null);
    setResultado({ contacto: c.contacto, ok: !!r?.ok, texto: r?.ok ? (tipo === "cerrar" ? "Caso cerrado" : "Confirmación reenviada") : (j.error ?? "No se pudo") });
    if (r?.ok) await cargar();
  }, [cargar]);

  // Envío inmediato: el mensaje aparece al tiro y se confirma por detrás. De a uno, para que lleguen en orden.
  const pendientesRef = useRef(pendientes); pendientesRef.current = pendientes;
  const fila = useRef<Promise<void>>(Promise.resolve());
  const mandar = useCallback((p: Pendiente) => {
    const poner = (x: Partial<Pendiente>) => setPendientes((l) => l.map((y) => (y.id === p.id ? { ...y, ...x } : y)));
    const enviar = async () => {
      const r = await enviarJson(`${URL_CHATS}/enviar`, { contacto: p.contacto, texto: p.texto.replace("[manual] ", "") }).catch(() => null);
      const j = await r?.json().catch(() => ({})) ?? {};
      if (r?.ok) { poner({ estado: "enviado", error: undefined }); cargar(); return; }
      const texto = r ? j.error ?? "No se pudo enviar" : "Se cortó la conexión. Mira si el mensaje llegó antes de reintentar.";
      poner({ estado: "falla", error: texto }); setResultado({ contacto: p.contacto, ok: false, texto: `Tu mensaje no salió: ${texto}` });
    };
    fila.current = fila.current.then(enviar);
  }, [cargar]);
  const enviar = useCallback((c: Conv, texto: string, mensajes: Msg[]) => { const p = nuevoPendiente(c.contacto, texto, mensajes, pendientesRef.current); setPendientes((l) => [...l, p]); mandar(p); }, [mandar]);
  const reintentar = useCallback((p: Pendiente) => { setResultado(null); setPendientes((l) => l.map((x) => (x.id === p.id ? { ...x, estado: "enviando", error: undefined } : x))); mandar(p); }, [mandar]);
  const quitar = useCallback((p: Pendiente) => { setResultado(null); setPendientes((l) => l.filter((x) => x.id !== p.id)); }, []);

  async function alternar(clave: Ajuste) {
    setGuardando(true);
    const r = await enviarJson(URL_CHATS, { [clave === "registrando" ? "registrar" : clave]: !datos?.[clave] }, "PATCH").catch(() => null);
    const j = await r?.json().catch(() => ({})) ?? {}; setGuardando(false);
    if (!r?.ok) { setError(j.error ?? "No se pudo cambiar"); return; }
    setDatos((d) => d && { ...d, [clave]: !!j[clave] }); version.current = ""; cargar();
  }

  const cuentas = useMemo(() => {
    const n = Object.fromEntries([...FILTROS.map((f) => [f.clave, 0]), ["todas", 0]]) as Record<Filtro, number>;
    for (const c of convs ?? []) if (canalFiltro === "todos" || (c.canal ?? "whatsapp") === canalFiltro) for (const f of Object.keys(n) as Filtro[]) if (enFiltro(c, f)) n[f]++;
    return n;
  }, [convs, canalFiltro]);
  const cuenta = (f: Filtro) => cuentas[f] ?? 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- el orden depende de la hora: se rehace cada minuto
  const ordenadas = useMemo(() => ordenarPor(convs ?? [], orden), [convs, orden, minuto]);
  // Cuántas hay de cada estado dentro de la pestaña y el canal elegidos.
  const enVista = useMemo(() => ordenadas.filter((c) => (canalFiltro === "todos" || (c.canal ?? "whatsapp") === canalFiltro) && enFiltro(c, filtro)), [ordenadas, filtro, canalFiltro]);
  const visibles = useMemo(() => {
    const q = sinTildes(buscar.trim()), num = /\d{3}/.test(buscar) ? buscar.replace(/\D/g, "") : "";
    return ordenadas.filter((c) => (canalFiltro === "todos" || (c.canal ?? "whatsapp") === canalFiltro) && (q ? sinTildes(nombreConv(c)).includes(q) || (!!num && (c.telefono ?? "").includes(num)) : enFiltro(c, filtro) && pasaEstado(c, estado)));
  }, [ordenadas, buscar, filtro, canalFiltro, estado]);
  const mostradas = useMemo(() => visibles.slice(0, tope), [visibles, tope]);
  useEffect(() => { setTope(FILAS_INICIALES); }, [filtro, canalFiltro, buscar, orden, estado]);
  // Las filas se van dibujando a medida que se baja.
  useEffect(() => {
    const el = fondo.current; if (!el || visibles.length <= tope) return;
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setTope((t) => t + 60); });
    o.observe(el); return () => o.disconnect();
  }, [visibles.length, tope]);
  const filaConv = (c: Conv) => <FilaConv key={c.contacto} c={c} elegida={elegida?.contacto === c.contacto} ocupada={accion === c.contacto} tieneCurso={tieneCurso} resultado={resultado?.contacto === c.contacto ? resultado : null} minuto={minuto} onAbrir={abrir} onAnticipar={anticipar} onEjecutar={ejecutar} />;

  return (
    <div className="space-y-4">
      <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1f2e] via-[#12323a] to-[#1d4d4a] px-5 py-5 text-white shadow-sm sm:px-7`}>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/80"><CanalIcono canal="whatsapp" className="h-3.5 w-3.5" /><CanalIcono canal="instagram" className="h-3.5 w-3.5" />WhatsApp e Instagram</span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Mensajes</h1>
            <p className="mt-1 text-sm text-white/70">{resumen ? (resumen.persona > 0 ? <><b className="text-white">{resumen.persona === 1 ? "1 persona espera" : `${resumen.persona} personas esperan`} tu respuesta.</b> Lo demás lo lleva el agente.</> : "Nadie te espera. El agente lleva todo.") : `Se borran solas a los ${dias} días.`}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setVerAjustes((v) => !v)} aria-expanded={verAjustes} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/20"><Settings2 className="h-4 w-4" />Ajustes</button>
            <button onClick={async () => { setActualizando(true); await cargar(); setActualizando(false); }} title="Actualizar" aria-label="Actualizar" className="rounded-full bg-white/10 p-2.5 text-white/80 hover:bg-white/20"><RefreshCw className={`h-4 w-4 ${actualizando ? "animate-spin" : ""}`} /></button>
          </div>
        </div>
        {verAjustes && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Interruptor titulo="Guardar chats" nota={registrando ? "Encendido" : "Apagado"} activo={registrando} onClick={() => alternar("registrando")} disabled={guardando} />
            {cerebro !== null && <Interruptor titulo="Agente inteligente" nota={cerebro ? "Encendido" : "Apagado"} activo={cerebro} onClick={() => alternar("cerebro")} disabled={guardando} />}
            {seguimiento !== null && <Interruptor titulo="Recordar reserva" nota={seguimiento ? "A quien no terminó" : "Apagado"} activo={seguimiento} onClick={() => alternar("seguimiento")} disabled={guardando} />}
            {seguimientoCurso !== null && <Interruptor titulo="Recordar curso" nota={seguimientoCurso ? "Una vez por persona" : "Apagado"} activo={seguimientoCurso} onClick={() => alternar("seguimientoCurso")} disabled={guardando} />}
            {comprension !== null && !cerebro && <Interruptor titulo="Entender antes" nota={comprension ? "Máx. 2 preguntas" : "Apagado"} activo={comprension} onClick={() => alternar("comprension")} disabled={guardando} />}
          </div>
        )}
        {datos && !registrando && <p className="mt-3 text-xs text-white/70">Al encenderlo se guardan los mensajes desde ese momento. Los clientes deberían saber que los atiende un asistente y que la conversación se guarda.</p>}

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

      {datos?.iaAgotada && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>La IA llegó a su tope del mes.</b> El agente responde solo con reglas fijas y te deriva más mensajes. Vuelve sola el día 1.</div>}
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="min-w-0">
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
            {convs && convs.length > 0 && (
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                <label className="min-w-0 text-[11px] text-brand-gray">Ordenar
                  <select value={orden} onChange={(e) => elegirOrden(e.target.value as OrdenBandeja)} className={CLASE_SELECT}>{ORDENES.map((o) => <option key={o.clave} value={o.clave}>{o.titulo}</option>)}</select>
                </label>
                <label className="min-w-0 text-[11px] text-brand-gray">Mostrar
                  <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoBandeja)} className={CLASE_SELECT}>{ESTADOS.filter((x) => x.clave !== "cupo" || tieneCurso).map((x) => <option key={x.clave} value={x.clave}>{x.clave === "todos" ? x.titulo : `${x.titulo} (${enVista.filter((c) => pasaEstado(c, x.clave)).length})`}</option>)}</select>
                </label>
              </div>
            )}
            {convs && convs.length > 5 && (
              <label className="mb-2 flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2"><Search className="h-4 w-4 text-brand-gray" /><input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={trayendo ? "Buscando en todos los chats…" : "Buscar por nombre o número"} aria-label="Buscar conversación" className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm" /></label>
            )}
            {convs && convs.length === 0 && <p className="py-6 text-center text-sm text-brand-gray">Todavía no hay conversaciones guardadas.</p>}
            <div className="-mx-2 space-y-1 px-2 lg:max-h-[max(300px,calc(100dvh-26rem))] lg:overflow-y-auto lg:overscroll-contain">
              {convs && !buscar.trim() && estado !== "todos" && cuenta(filtro) > 0 && visibles.length === 0 && <p className="py-6 text-center text-sm text-brand-gray">Ninguna con ese filtro. <button onClick={() => setEstado("todos")} className="font-semibold text-brand-blue">Ver todas</button></p>}
              {convs && convs.length > 0 && !buscar.trim() && cuenta(filtro) === 0 && <p className="py-6 text-center text-sm text-brand-gray">{filtro === "persona" ? "Nadie te está esperando 🎉" : filtro === "publicidad" ? "Todavía no llega nadie por un anuncio. Se marcan solos cuando tocan un anuncio de Meta que abre el WhatsApp del agente." : "No hay ninguna."}</p>}
              {filtro === "publicidad" && !buscar.trim()
                ? agruparPorAnuncio(visibles, Date.now(), orden).map((g) => <div key={g.clave} className="space-y-1 pb-2"><p className="flex items-center gap-1.5 px-1 pt-2 text-xs font-semibold text-violet-800"><Megaphone className="h-3.5 w-3.5 flex-shrink-0" /><span className="min-w-0 truncate">{g.nombre}</span><span className="flex-shrink-0 text-brand-gray">{g.personas.length} {g.personas.length === 1 ? "persona" : "personas"}</span></p>{g.personas.map(filaConv)}</div>)
                : mostradas.map(filaConv)}
              {!convs && !error && <div aria-hidden className="space-y-2">{Array.from({ length: 7 }, (_, i) => <div key={i} className="h-[62px] rounded-xl bg-gray-100 motion-safe:animate-pulse dark:bg-white/5" />)}</div>}
              <div className="relative"><div ref={fondo} aria-hidden className="pointer-events-none absolute bottom-0 h-[600px] w-px" />{filtro !== "publicidad" && visibles.length > tope && <button onClick={() => setTope((t) => t + 60)} className="w-full py-3 text-center text-xs font-semibold text-brand-gray">Mostrar más</button>}</div>
              {hayMas && <button onClick={traerTodo} disabled={trayendo} className="w-full rounded-xl py-3 text-center text-xs font-semibold text-brand-blue disabled:opacity-50">{trayendo ? "Cargando…" : "Ver conversaciones más antiguas"}</button>}
            </div>
          </Panel>
        </div>

        <div ref={chat} className="min-w-0">
          {vigente && elegida
            ? <Hilo key={vigente.contacto} conv={vigente} base={base} tieneCurso={tieneCurso} cerrando={accion === vigente.contacto} pendientes={pendientes} borrador={borradores.current.get(vigente.contacto) ?? ""}
                onBorrador={(k, t) => { borradores.current.set(k, t); }} onEnviar={enviar} onReintentar={reintentar} onQuitar={quitar} onVolver={volver} onTodos={verTodos} onCerrarCaso={(c) => ejecutar(c, "cerrar")} onCambio={cargar} />
            : <div className="hidden lg:block"><Panel title="Conversación" subtitle="Elige una conversación para verla"><div className="flex flex-col items-center gap-2 py-12 text-brand-gray"><MessageCircle className="h-8 w-8" /><p className="text-sm">Elige una conversación de la lista</p></div></Panel></div>}
        </div>
      </div>

      <details className="group">
        <summary className="cursor-pointer select-none rounded-2xl border border-gray-100 bg-white px-4 py-3 text-sm font-semibold text-brand-dark">Probar y enseñarle al agente</summary>
        <div className="mt-3 space-y-4">
      {cerebro !== null && <ProbarAgente />}

      <AprenderPanel
        nombre={(contacto) => { const c = convs?.find((x) => x.contacto === contacto); return c ? nombreConv(c) : null; }}
        onVer={(contacto) => { const c = convs?.find((x) => x.contacto === contacto); if (c) { setFiltro("todas"); setElegida(c); setTimeout(() => chat.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300); } }}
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
