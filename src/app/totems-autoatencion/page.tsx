"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Qr } from "@/components/totem/qr";
import { mediosDelTotem } from "@/lib/totem-medios";
import { Fiestas, textoFiestas, type TemaTotem } from "@/components/totem/fiestas";
import "./fiestas.css";

// Tótem de autoatención: pantalla HORIZONTAL táctil en el local (pensado para 1920x1080; todo escala con el tamaño de la pantalla).
// Sin sesión: todo pasa por /api/totem/* con el código corto de la cita. Vuelve solo al inicio tras 60 s sin tocarlo.
// En pantallas angostas (celular vertical) las columnas se apilan, pero el diseño es horizontal.

type Pantalla = "cupon" | "efectivo" | "inicio" | "codigo" | "vincular" | "cita" | "pagoqr" | "pagoterm" | "nohora" | "reservar" | "pagar" | "productos" | "quien" | "pagoprod" | "servicios" | "upsell" | "otro" | "info" | "contacto" | "gracias";
interface Cita { promo?: { codigo: string; descuento: number; pagos: string[] } | null; saldo?: number; barberId?: string | null; id: string; fecha?: string | null; hora: string; servicio: string; profesional: string; cliente: string; llego: boolean; completada?: boolean; code: string | null }
interface Producto { id: string; name: string; price: number; category: string | null; cosmetico?: boolean }
interface Info { tema?: TemaTotem; pagoEfectivo?: boolean; modulos?: number; whatsapp?: string | null; web?: string | null; negocio: { name: string; logo_url: string | null }; reserva: string | null; reservaPantalla: string | null; productos: Producto[]; profesionales?: { id: string; name: string }[]; pagoQr?: boolean; pagoTerminal?: boolean; tarjetaElige?: boolean; info: { title: string; body: string }[] }

// Caracteres del código que se confunden al leerlo: se le recuerdan al cliente solo los que escribió.
const PARECIDOS: [string, string][] = [["G", "6"], ["B", "8"], ["S", "5"], ["Z", "2"]];
const parecidos = (codigo: string) => {
  const p = PARECIDOS.filter(([a, b]) => codigo.includes(a) || codigo.includes(b)).map(([a, b]) => `la letra ${a} y el número ${b}`);
  return p.length ? ` Ojo: se parecen ${p.join("; ")}.` : "";
};

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ".split("");
const NUMEROS = "23456789".split("");
const plata = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

// Fila de opción: número en mono, título, detalle y flecha. Sin íconos ni emojis.
function Opcion({ n, t, d }: { n?: string; t: string; d: string }) {
  return (
    <>
      <span className="flex items-center gap-6">
        {n && <span className="tt-mono text-lg text-white/35">{n}</span>}
        <span><span className="block">{t}</span><span className="mt-1 block font-[family-name:var(--font-body)] text-xl font-normal text-white/60">{d}</span></span>
      </span>
      <span aria-hidden className="text-3xl text-white/35">→</span>
    </>
  );
}

// Botón de «caja» cuando la promoción limita los medios de pago: el equipo recibe el aviso y cobra.
const textoCaja = (m: { efectivo: boolean; transferencia: boolean }, hayEfectivo: boolean) =>
  `${hayEfectivo ? "Pagar con transferencia" : `Pagar ${[m.efectivo && "en efectivo", m.transferencia && "con transferencia"].filter(Boolean).join(" o ") || "en caja"}`} (avisamos al equipo)`;

// Elementos gráficos y flotantes del sitio de re-booking: tarjetas y círculos que flotan despacio, en blanco con baja opacidad sobre negro.
function Fondo() {
  const tarjeta = "absolute rounded-2xl border border-white/[0.10] bg-[#111312] shadow-[0_26px_46px_-28px_rgba(0,0,0,0.9)]";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <style>{`
        @keyframes ttFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-14px); } }
        @keyframes ttDrift { 0%,100% { transform: translate(0,0); } 50% { transform: translate(14px,-20px); } }
        @keyframes ttPulse { 0% { box-shadow: 0 0 0 0 rgba(255,255,255,0.28); } 70% { box-shadow: 0 0 0 22px rgba(255,255,255,0); } 100% { box-shadow: 0 0 0 0 rgba(255,255,255,0); } }
      `}</style>
      <div className="absolute -left-40 -top-40 h-[40rem] w-[40rem] rounded-full" style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.07), transparent)" }} />
      <div className="absolute -bottom-48 -right-40 h-[40rem] w-[40rem] rounded-full" style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.05), transparent)" }} />
      {/* tarjetas flotantes (como las del landing), sin texto */}
      <div className={`${tarjeta} right-[1%] top-[4%] h-28 w-60 opacity-80`} style={{ animation: "ttFloat 7s ease-in-out infinite" }}>
        <span className="absolute left-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-white/80"><svg className="h-5 w-5 text-[#0A0A0A]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 12.5l4 4 8-9" /></svg></span>
        <span className="absolute left-[68px] top-6 h-2.5 w-24 rounded-full bg-white/25" /><span className="absolute left-[68px] top-11 h-2.5 w-16 rounded-full bg-white/15" />
        <span className="absolute bottom-4 left-5 h-2 w-40 rounded-full bg-white/10" />
      </div>
      <div className={`${tarjeta} bottom-[4%] left-[1%] h-24 w-56 opacity-75`} style={{ animation: "ttFloat 8.4s ease-in-out 1s infinite" }}>
        <span className="absolute left-5 top-5 h-9 w-9 rounded-xl bg-white/15" />
        <span className="absolute left-[68px] top-6 h-2.5 w-20 rounded-full bg-white/25" /><span className="absolute left-[68px] top-11 h-2.5 w-28 rounded-full bg-white/15" />
      </div>
      <div className={`${tarjeta} bottom-[5%] right-[1%] h-20 w-44 opacity-70`} style={{ animation: "ttFloat 9s ease-in-out 0.5s infinite" }}>
        <span className="absolute left-4 top-4 h-2.5 w-12 rounded-full bg-white/25" />
        <span className="absolute bottom-4 left-4 flex items-end gap-1.5"><i className="block h-4 w-2.5 rounded-sm bg-white/20" /><i className="block h-7 w-2.5 rounded-sm bg-white/30" /><i className="block h-5 w-2.5 rounded-sm bg-white/20" /><i className="block h-9 w-2.5 rounded-sm bg-white/40" /></span>
      </div>
      {/* círculos y puntos */}
      <span className="absolute right-[30%] top-[30%] h-24 w-24 rounded-full border border-white/[0.12]" style={{ animation: "ttDrift 11s ease-in-out infinite" }} />
      <span className="absolute left-[8%] top-[18%] h-10 w-10 rounded-full border border-white/[0.18]" style={{ animation: "ttDrift 9s ease-in-out 1s infinite" }} />
      <span className="absolute bottom-[30%] right-[8%] h-3.5 w-3.5 rounded-full bg-white/40" style={{ animation: "ttDrift 8s ease-in-out 0.4s infinite, ttPulse 2.8s infinite" }} />
      <span className="absolute left-[30%] top-[6%] h-2.5 w-2.5 rounded-full bg-white/30" style={{ animation: "ttDrift 10s ease-in-out 2s infinite" }} />
    </div>
  );
}

// Teclado en pantalla en formato QWERTY (números arriba). Los códigos nunca llevan I, O, 0 ni 1 (se confunden): esas teclas se ven apagadas y
// no escriben nada, pero se mantienen en su lugar para que el teclado sea el de siempre. Se usa para el código del cliente y el del negocio.
const FILAS_TECLADO = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const TECLAS_VALIDAS = new Set([...LETRAS, ...NUMEROS]);
function Teclado({ onTecla, onBorrar, todas }: { onTecla: (k: string) => void; onBorrar: () => void; todas?: boolean }) {
  return (
    <div className="space-y-3">
      {FILAS_TECLADO.map((fila, i) => (
        <div key={fila} className="flex justify-center gap-3" style={{ paddingInline: i === 2 ? "3.2%" : i === 3 ? "8%" : 0 }}>
          {fila.split("").map((k) => {
            const valida = todas || TECLAS_VALIDAS.has(k);
            return (
              <button key={k} disabled={!valida} onClick={() => onTecla(k)} aria-label={k}
                className={`flex-1 rounded-xl border py-5 text-4xl font-bold ${valida ? "border-white/[0.12] bg-white/[0.04] active:bg-white/15" : "border-white/[0.05] bg-transparent text-white/15"}`}>{k}</button>
            );
          })}
          {i === 3 && <button onClick={onBorrar} className="flex-[2] rounded-xl border border-white/20 bg-white/[0.08] py-5 text-2xl font-bold active:bg-white/15">Borrar</button>}
        </div>
      ))}
    </div>
  );
}

function Totem() {
  const params = useSearchParams();
  const [codigo, setCodigo] = useState<string | null>(null); // null = aún leyendo el equipo; "" = sin configurar
  const [escrito, setEscrito] = useState("");
  const [tocesLogo, setTocesLogo] = useState(0);
  // Módulo de ESTE equipo (Módulo 1, 2…): se elige una vez y se guarda en el equipo. Va en cada llamada para que dos tótems del local no se estorben.
  const [modulo, setModulo] = useState(0);
  const moduloRef = useRef(0);
  moduloRef.current = modulo;
  const fx = (url: string, init: RequestInit = {}) =>
    fetch(url, { ...init, headers: { ...(init.headers || {}), ...(moduloRef.current ? { "x-totem-modulo": String(moduloRef.current) } : {}) } });
  useEffect(() => {
    let n = parseInt(params.get("modulo") || "", 10);
    if (!(n >= 1 && n <= 9)) { try { n = parseInt(localStorage.getItem("totem_modulo") || "", 10); } catch { n = NaN; } }
    if (n >= 1 && n <= 9) setModulo(n);
  }, [params]);
  const elegirModulo = (n: number) => { try { localStorage.setItem("totem_modulo", String(n)); } catch { /* */ } setModulo(n); };
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [pantalla, setPantalla] = useState<Pantalla>("inicio");
  const [code, setCode] = useState("");
  const [citas, setCitas] = useState<Cita[]>([]);
  const [msg, setMsg] = useState("");
  const [sinCita, setSinCita] = useState<false | "sin" | "pagada">(false); // el código no tiene cita hoy: nunca se corta el flujo (corregir, avisar al equipo o reservar)
  const [gracias, setGracias] = useState("");
  const [cargando, setCargando] = useState(false);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [modo, setModo] = useState<"llegue" | "pagar">("llegue");
  const [pagoQr, setPagoQr] = useState<{ id: string; url: string; monto: number; abono: number } | null>(null);
  const [pagoEfe, setPagoEfe] = useState<{ id: string; monto: number; profesional: string | null } | null>(null);
  const [pagoTerm, setPagoTerm] = useState<{ id: string; monto: number; abono: number; profesional: string | null } | null>(null);
  // Compra de productos: quién vendió (por código del cliente o elegido de la lista) y a qué pantalla volver si el pago falla o se cancela.
  const [vendedor, setVendedor] = useState<{ code?: string; barberId?: string; nombre?: string } | null>(null);
  const [codigoProd, setCodigoProd] = useState("");
  const [origenPago, setOrigenPago] = useState<"cita" | "pagoprod">("cita");
  // Agregar o cambiar el servicio de la cita antes de pagar.
  const [svcCita, setSvcCita] = useState<Cita | null>(null);
  const [svcLista, setSvcLista] = useState<{ id: string; name: string; price: number; duration: number; publicDuration?: number }[]>([]);
  const [svcSel, setSvcSel] = useState<string[]>([]);
  // Antes de pagar se ofrece un producto para el cabello (solo cosméticos): una sola vez por atención.
  const [upsellHecho, setUpsellHecho] = useState(false);
  // Otra persona (otro cliente, otro código) que paga en el mismo cobro; cada una queda con su propia venta.
  const [otros, setOtros] = useState<{ code: string; cliente: string; citas: Cita[] }[]>([]);
  const [codigoOtro, setCodigoOtro] = useState("");
  // Código de promoción escrito en el tótem; `puesto` = el que se aplicó en esta atención (se puede quitar).
  const [promoEscrita, setPromoEscrita] = useState("");
  const [promoPuesta, setPromoPuesta] = useState("");
  const [extra, setExtra] = useState<Record<string, number>>({});
  const pendienteRef = useRef<((pr: { id: string; cantidad: number }[]) => void) | null>(null);
  const [vinculo, setVinculo] = useState<{ token: string; url: string; code?: string; nombre?: string } | null>(null); // «Ver mi código»: QR → correo en el celular
  const [instalador, setInstalador] = useState<any>(null); // evento «beforeinstallprompt» de Chrome (instalar como aplicación)
  const [instalada, setInstalada] = useState(false);
  const ultimo = useRef(Date.now());
  const pantallaRef = useRef<Pantalla>("inicio");
  useEffect(() => { pantallaRef.current = pantalla; }, [pantalla]);

  const inicio = useCallback(() => {
    setPantalla("inicio"); setCode(""); setCitas([]); setMsg(""); setCarrito({}); setGracias(""); setModo("llegue"); setPagoQr(null); setPagoTerm(null); setPagoEfe(null); setVinculo(null); setSinCita(false); setVendedor(null); setCodigoProd(""); setOrigenPago("cita"); setUpsellHecho(false); setOtros([]); setCodigoOtro(""); setExtra({}); setPromoEscrita(""); setPromoPuesta(""); pendienteRef.current = null;
  }, []);

  // Reinicio por inactividad (60 s) y reloj de toque.
  useEffect(() => {
    const tocar = () => { ultimo.current = Date.now(); };
    window.addEventListener("pointerdown", tocar);
    const t = setInterval(() => { if (Date.now() - ultimo.current > (pantallaRef.current === "reservar" ? 300_000 : (pantallaRef.current === "pagoqr" || pantallaRef.current === "pagoterm" || pantallaRef.current === "efectivo" || pantallaRef.current === "pagoprod" || pantallaRef.current === "vincular") ? 240_000 : 60_000)) { ultimo.current = Date.now(); inicio(); } }, 5_000);
    return () => { window.removeEventListener("pointerdown", tocar); clearInterval(t); };
  }, [inicio]);

  // Pantalla completa: sin la barra de Chrome. Si el tótem está instalado como aplicación ya abre así; si se abrió en el navegador,
  // al primer toque se pide pantalla completa (el navegador solo la permite después de un toque).
  useEffect(() => {
    try { setInstalada(window.matchMedia("(display-mode: fullscreen)").matches || window.matchMedia("(display-mode: standalone)").matches); } catch { /* */ }
    const alInstalar = (e: Event) => { e.preventDefault(); setInstalador(e); };
    const yaInstalada = () => { setInstalada(true); setInstalador(null); };
    window.addEventListener("beforeinstallprompt", alInstalar);
    window.addEventListener("appinstalled", yaInstalada);
    const pantallaCompleta = () => {
      try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch { /* */ }
    };
    window.addEventListener("pointerdown", pantallaCompleta, { once: true });
    return () => { window.removeEventListener("beforeinstallprompt", alInstalar); window.removeEventListener("appinstalled", yaInstalada); window.removeEventListener("pointerdown", pantallaCompleta); };
  }, []);

  // Después de "gracias", vuelve solo.
  useEffect(() => {
    if (pantalla !== "gracias") return;
    const t = setTimeout(inicio, 6_000);
    return () => clearTimeout(t);
  }, [pantalla, inicio]);

  // El código del negocio se escribe UNA vez en el equipo y queda guardado: al encender, abre directo en el inicio.
  useEffect(() => {
    let guardado = "";
    try { guardado = localStorage.getItem("totem_codigo") || ""; } catch { /* sin almacenamiento: se pedirá cada vez */ }
    const url = (params.get("codigo") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    setCodigo(url || guardado);
  }, [params]);

  useEffect(() => {
    if (!codigo) return;
    setError(""); setInfo(null);
    fx(`/api/totem/info?codigo=${encodeURIComponent(codigo)}`).then(async (r) => {
      if (!r.ok) {
        try { localStorage.removeItem("totem_codigo"); } catch { /* */ }
        setMsg("Ese código no existe o el tótem está apagado. Revísalo en Configuración > Tótem de autoatención.");
        setEscrito("");
        setCodigo("");
        return;
      }
      try { localStorage.setItem("totem_codigo", codigo); } catch { /* */ }
      setMsg("");
      setInfo(await r.json());
    }).catch(() => setError("Sin conexión. Avisa a quien te atiende."));
  }, [codigo]);

  const post = async (ruta: string, cuerpo: Record<string, any>) => {
    const r = await fx(`/api/totem/${ruta}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo, ...cuerpo }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  };

  // «Ver mi código»: el tótem crea una sesión y muestra un QR; el cliente escribe su correo en su celular y el tótem recibe su código.
  const abrirVinculo = async () => {
    setCargando(true); setMsg("");
    const { ok, d } = await post("vincular/crear", { modo });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos crear el código QR"); return; }
    setVinculo({ token: d.token, url: d.url });
    setPantalla("vincular");
  };

  // Mientras se muestra ese QR, se pregunta cada 2 s si el cliente ya escribió su correo (y si eligió «Ir a pagar» o «Ya llegué»).
  useEffect(() => {
    if (pantalla !== "vincular" || !vinculo?.token || !codigo) return;
    const t = setInterval(async () => {
      try {
        const r = await fx(`/api/totem/vincular/estado?codigo=${encodeURIComponent(codigo)}&t=${vinculo.token}`);
        const d = await r.json();
        if (d.estado === "expirado") { setVinculo(null); setMsg("El código QR venció. Vuelve a tocar «Ver mi código»."); setPantalla("codigo"); }
        else if (d.estado === "vinculado") setVinculo((v) => (v && !v.code ? { ...v, code: d.code, nombre: d.nombre || "" } : v));
        else if (d.estado === "listo") { setVinculo(null); setCode(d.code); const m = d.accion === "pagar" ? "pagar" : "llegue"; setModo(m); await buscar(d.code, m); }
      } catch { /* se reintenta */ }
    }, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pantalla, vinculo?.token, codigo]);

  const buscar = async (codigoCliente?: string, modoBusqueda: string = modo) => {
    const codigoUsado = codigoCliente || code;
    setCargando(true); setMsg(""); setSinCita(false);
    const { ok, d } = await post("buscar", { code: codigoUsado, modo: modoBusqueda });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos buscar tu cita"); return; }
    if (!d.citas?.length) { setSinCita(d.yaPagada ? "pagada" : "sin"); return; }
    setCitas(d.citas); setPantalla("cita");
  };

  const llegue = async (c: Cita) => {
    setCargando(true);
    const { ok, d } = await post("llegue", { appointmentId: c.id, code });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos avisar"); return; }
    setGracias(`¡Gracias ${c.cliente}! Ya le avisamos a ${c.profesional || "tu profesional"} que llegaste. Toma asiento, en un momento te atienden.`);
    setPantalla("gracias");
  };

  const pedirPagar = async () => {
    setCargando(true);
    const { ok, d } = await post("solicitud", { tipo: "pago", code });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos avisar"); return; }
    setGracias("Listo, ya le avisamos al equipo que quieres pagar. En un momento te atienden en caja.");
    setPantalla("gracias");
  };

  // Antes de cobrar (tarjeta o QR) se pregunta si quiere agregar un producto para el cabello. Solo una vez por atención y solo si hay cosméticos.
  const extras = (info?.productos || []).filter((p) => p.cosmetico || /consum|bebida/i.test(p.category || "")).sort((a, b) => Number(!!a.cosmetico) - Number(!!b.cosmetico)); // bebidas primero
  const conUpsell = (fn: (pr: { id: string; cantidad: number }[]) => void) => {
    if (upsellHecho || extras.length === 0) { fn([]); return; }
    pendienteRef.current = fn; setMsg(""); setPantalla("upsell");
  };
  const seguirDelUpsell = (agregar: boolean) => {
    const fn = pendienteRef.current; pendienteRef.current = null;
    const pr = agregar ? Object.entries(extra).filter(([, n]) => n > 0).map(([id, cantidad]) => ({ id, cantidad })) : [];
    setUpsellHecho(true);
    if (!agregar) setExtra({});
    setPantalla("cita");
    if (fn) fn(pr);
  };

  // Agregar a otra persona al mismo pago: se escribe SU código; solo entran sus citas de hoy con el mismo profesional.
  const agregarOtraPersona = async () => {
    if (codigoOtro.length !== 5) return;
    if (codigoOtro === code || otros.some((o) => o.code === codigoOtro)) { setMsg("Ese código ya está en el pago."); return; }
    setCargando(true); setMsg("");
    const { ok, d } = await post("buscar", { code: codigoOtro, modo: "pagar" });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos buscar esa cita"); return; }
    const barber = citas[0]?.barberId;
    const validas: Cita[] = (d.citas || []).filter((x: Cita) => x.barberId && x.barberId === barber && (x.saldo || 0) > 0);
    if (!validas.length) { setMsg(`Esa persona no tiene una cita para pagar hoy con ${citas[0]?.profesional || "el mismo profesional"}.`); return; }
    setOtros((l) => [...l, { code: codigoOtro, cliente: validas[0].cliente, citas: validas }]);
    setCodigoOtro(""); setMsg(""); setPantalla("cita");
  };

  const aplicarPromo = async (cupon: string, quitar = false) => {
    setCargando(true); setMsg("");
    const { ok, d } = await post("cupon", { code, appointmentIds: citas.map((x) => x.id), cupon, quitar });
    if (!ok) { setCargando(false); setMsg(d.error || "No pudimos aplicar el código"); return; }
    setPromoPuesta(quitar ? "" : d.cupon); setPromoEscrita("");
    await buscar(code); // vuelve a leer la cita con el monto nuevo
    setCargando(false);
  };

  const abrirServicios = async (c: Cita) => {
    setCargando(true); setMsg("");
    const { ok, d } = await post("cita-servicios", { appointmentId: c.id, code });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos cargar los servicios"); return; }
    setSvcCita(c); setSvcLista(d.servicios || []); setSvcSel(d.actuales || []);
    setPantalla("servicios");
  };

  const guardarServicios = async () => {
    if (!svcCita || svcSel.length === 0) return;
    setCargando(true); setMsg("");
    const { ok, d } = await post("cita-servicios", { appointmentId: svcCita.id, code, serviceIds: svcSel });
    if (!ok) { setCargando(false); setMsg(d.error || "No pudimos cambiar el servicio"); return; }
    await buscar(code); // vuelve a leer la cita con el servicio y el monto nuevos
    setCargando(false);
  };

  // Efectivo: se crea el pedido y se espera a que el profesional confirme en su celular que recibió el dinero.
  const crearPagoEfectivo = async (c: Cita, ids?: string[], productos?: { id: string; cantidad: number }[], otrosPay?: { code: string; appointmentIds: string[] }[]) => {
    setCargando(true); setMsg("");
    const { ok, d } = await post("pago-efectivo", { appointmentId: c.id, appointmentIds: ids, code, productos, otros: otrosPay });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos avisar"); return; }
    setPagoEfe({ id: d.id, monto: d.monto, profesional: d.profesional || null });
    setPantalla("efectivo");
  };
  const cancelarPagoEfectivo = async () => {
    if (pagoEfe) { try { await post("pago-cancelar", { id: pagoEfe.id }); } catch { /* se sigue igual */ } }
    setPagoEfe(null); setMsg(""); setPantalla("cita");
  };
  useEffect(() => {
    if (pantalla !== "efectivo" || !pagoEfe || !codigo) return;
    const t = setInterval(async () => {
      try {
        const r = await fx(`/api/totem/pago-estado?codigo=${encodeURIComponent(codigo)}&id=${pagoEfe.id}`);
        const d = await r.json();
        if (d.estado === "paid") { setPagoEfe(null); setGracias("¡Pago en efectivo confirmado! Gracias."); setPantalla("gracias"); }
        else if (d.estado === "failed") { setPagoEfe(null); setMsg("No se confirmó el efectivo. Por favor, habla con quien te atiende."); setPantalla("cita"); }
        else if (d.estado === "cancelled") { setPagoEfe(null); setMsg("El pago en efectivo se canceló."); setPantalla("cita"); }
      } catch { /* se reintenta */ }
    }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pantalla, pagoEfe, codigo]);

  const crearPagoQr = async (c: Cita, ids?: string[], productos?: { id: string; cantidad: number }[], otrosPay?: { code: string; appointmentIds: string[] }[]) => {
    setCargando(true); setMsg("");
    const { ok, d } = await post("pago-qr", { appointmentId: c.id, appointmentIds: ids, code, productos, otros: otrosPay });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos crear el pago"); return; }
    setPagoQr({ id: d.id, url: d.url, monto: d.monto, abono: d.abono });
    setPantalla("pagoqr");
  };

  const crearPagoTerminal = async (c: Cita, tarjeta: "debito" | "credito", ids?: string[], productos?: { id: string; cantidad: number }[], otrosPay?: { code: string; appointmentIds: string[] }[]) => {
    setCargando(true); setMsg("");
    const { ok, d } = await post("pago-terminal", { appointmentId: c.id, appointmentIds: ids, code, tarjeta, productos, otros: otrosPay });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos enviar el cobro a la máquina"); return; }
    setPagoTerm({ id: d.id, monto: d.monto, abono: d.abono, profesional: d.profesional || null });
    setPantalla("pagoterm");
  };

  const cancelarPagoTerminal = async () => {
    if (pagoTerm) {
      try {
        const { d } = await post("pago-cancelar", { id: pagoTerm.id });
        if (d?.estado === "paid") { setPagoTerm(null); setGracias("¡Pago recibido! Gracias. Ya avisamos a tu profesional."); setPantalla("gracias"); return; }
        if (d?.estado === "pending") { setMsg(d.error || "La máquina todavía tiene el cobro activo."); return; } // se sigue esperando
      } catch { /* sin conexión: la revisión automática registra el pago si pasó */ }
    }
    setPagoTerm(null); setMsg(""); setPantalla(origenPago);
  };

  // Cobro trabado en la máquina: cancela lo que quedó en su fila y vuelve a las opciones de pago.
  const limpiarFilaPos = async () => {
    if (!pagoTerm) return;
    setCargando(true); setMsg("");
    const { ok, d } = await post("pago-cancelar", { id: pagoTerm.id, limpiar: true });
    setCargando(false);
    if (d?.estado === "paid") { setPagoTerm(null); setGracias("¡Pago recibido! Gracias. Ya avisamos a tu profesional."); setPantalla("gracias"); return; }
    if (!ok || d?.estado === "pending") { setMsg(d?.error || "No se pudo limpiar. Avisa a quien te atiende."); return; }
    setPagoTerm(null); setPantalla(origenPago);
    setMsg("Listo, la máquina quedó libre. Elige cómo pagar.");
  };

  // A los 2 minutos sin pagar en la máquina se avisa al equipo.
  useEffect(() => {
    if (pantalla !== "pagoterm" || !pagoTerm) return;
    const t = setTimeout(() => { post("solicitud", { tipo: "maquina", code }).catch(() => {}); }, 120_000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pantalla, pagoTerm?.id]);

  // Compra de productos: cobra a nombre del profesional que vendió (su máquina o su cuenta de Mercado Pago, según corresponda).
  const crearPagoProducto = async (medio: "terminal" | "qr", tarjeta: "debito" | "credito" = "debito") => {
    const productos = Object.entries(carrito).filter(([, n]) => n > 0).map(([id, cantidad]) => ({ id, cantidad }));
    if (!productos.length || !vendedor) return;
    setCargando(true); setMsg("");
    const { ok, d } = await post("pago-producto", { productos, code: vendedor.code, barberId: vendedor.barberId, medio, tarjeta });
    setCargando(false);
    if (!ok) {
      setMsg(d.error || "No pudimos crear el cobro");
      if (d.pedirProfesional) { setVendedor(null); setPantalla("quien"); }
      return;
    }
    setOrigenPago("pagoprod");
    if (medio === "qr") { setPagoQr({ id: d.id, url: d.url, monto: d.monto, abono: 0 }); setPantalla("pagoqr"); }
    else { setPagoTerm({ id: d.id, monto: d.monto, abono: 0, profesional: d.profesional || null }); setPantalla("pagoterm"); }
  };

  // Mientras la máquina espera la tarjeta, se pregunta cada 3 s cómo va el cobro.
  useEffect(() => {
    if (pantalla !== "pagoterm" || !pagoTerm || !codigo) return;
    const t = setInterval(async () => {
      try {
        const r = await fx(`/api/totem/pago-estado?codigo=${encodeURIComponent(codigo)}&id=${pagoTerm.id}`);
        const d = await r.json();
        if (d.estado === "paid") { setGracias("¡Pago recibido! Gracias. Ya avisamos a tu profesional."); setPantalla("gracias"); }
        else if (d.estado === "failed") { setPagoTerm(null); setMsg("La máquina no aprobó el pago. Puedes intentar de nuevo o pagar con el equipo."); setPantalla(origenPago); }
        else if (d.estado === "cancelled") { setPagoTerm(null); setMsg("El cobro se canceló."); setPantalla(origenPago); }
        else if (d.estado === "expired") { setPagoTerm(null); setGracias("Se agotó el tiempo de espera. Si la máquina alcanzó a cobrarte, avisa a quien te atiende: lo verificaremos."); setPantalla("gracias"); }
      } catch { /* se reintenta */ }
    }, 3000);
    return () => clearInterval(t);
  }, [pantalla, pagoTerm, codigo, origenPago]);

  // Mientras se muestra el QR, se pregunta cada 3 s si ya se pagó.
  useEffect(() => {
    if (pantalla !== "pagoqr" || !pagoQr || !codigo) return;
    const t = setInterval(async () => {
      try {
        const r = await fx(`/api/totem/pago-estado?codigo=${encodeURIComponent(codigo)}&id=${pagoQr.id}`);
        const d = await r.json();
        if (d.estado === "paid") { setGracias("¡Pago recibido! Gracias. Ya avisamos a tu profesional."); setPantalla("gracias"); }
      } catch { /* se reintenta */ }
    }, 3000);
    return () => clearInterval(t);
  }, [pantalla, pagoQr, codigo]);

  const pedirProductos = async () => {
    const productos = Object.entries(carrito).filter(([, n]) => n > 0).map(([id, cantidad]) => ({ id, cantidad }));
    if (!productos.length) return;
    setCargando(true);
    const { ok, d } = await post("solicitud", { tipo: "producto", productos, code: vendedor?.code, barberId: vendedor?.barberId });
    setCargando(false);
    if (!ok) { setMsg(d.error || "No pudimos avisar"); return; }
    setGracias("Listo. Avisamos para que te lo lleven y te lo cobren.");
    setPantalla("gracias");
  };

  const instalar = async () => {
    if (!instalador) return;
    try { instalador.prompt(); await instalador.userChoice; } catch { /* */ }
    setInstalador(null);
  };

  const colorFondo = "bg-[#0A0A0A] text-white";
  const boton = "tt-boton tt-display flex w-full items-center justify-between gap-6 rounded-2xl border border-white/[0.12] bg-white/[0.04] px-8 py-5 text-left text-3xl font-semibold transition active:scale-[0.995] active:bg-white/[0.08]";
  const principal = "tt-principal tt-display w-full rounded-2xl bg-white px-8 py-6 text-center text-3xl font-semibold text-[#0A0A0A] transition active:bg-white/80 disabled:opacity-40";
  const secundario = "w-full rounded-2xl border border-white/[0.12] bg-white/[0.04] px-8 py-5 text-center text-2xl font-bold active:bg-white/10";
  const aviso = "rounded-2xl bg-red-500/15 p-5 text-2xl text-red-300";
  const caja = "rounded-2xl border border-white/[0.12] bg-white/[0.04]";
  const volver = (
    <button onClick={inicio} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Inicio</button>
  );
  const contenedor = "relative z-10 mx-auto flex min-h-screen w-full max-w-[112rem] flex-col px-14 py-8";

  // Pantalla de configuración del equipo (primera vez o código inválido).
  if (codigo === null) return <main className={`flex min-h-screen items-center justify-center text-2xl ${colorFondo}`}>Cargando…</main>;
  if (codigo === "") {
    return (
      <div className="relative min-h-screen bg-[#0A0A0A]">
        <Fondo />
        <main className={`${contenedor} text-white`}>
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-2">
            <div>
              <h1 className="tt-display mb-4 text-6xl font-semibold">Configurar este tótem</h1>
              <p className="mb-8 text-2xl text-white/65">Escribe el código del negocio (7 letras o números). Lo encuentras en re-booking, en Configuración &gt; Tótem de autoatención. Se guarda en este equipo y no se vuelve a pedir.</p>
              <div className="mb-8 flex gap-3">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="flex h-24 w-[4.5rem] items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-5xl font-semibold">{escrito[i] || ""}</div>
                ))}
              </div>
              {msg && <p className={`mb-6 ${aviso}`}>{msg}</p>}
              <button className={principal} disabled={escrito.length !== 7} onClick={() => setCodigo(escrito)}>Abrir tótem</button>
              {!instalada && instalador && (
                <button onClick={instalar} className={`${secundario} mt-4`}>Instalar como aplicación (sin barra de Chrome)</button>
              )}
              {!instalada && !instalador && (
                <p className="mt-5 text-lg text-white/50">Para quitar la barra de Chrome: menú de Chrome (⋮) &gt; «Instalar app» o «Agregar a la pantalla de inicio», y abre el tótem desde ese ícono.</p>
              )}
            </div>
            <Teclado onTecla={(k) => { setMsg(""); setEscrito((c) => (c.length < 7 ? c + k : c)); }} onBorrar={() => setEscrito((c) => c.slice(0, -1))} />
          </div>
        </main>
      </div>
    );
  }
  if (error) return <main className={`flex min-h-screen items-center justify-center p-10 text-center text-3xl ${colorFondo}`}>{error}</main>;
  if (!info) return <main className={`flex min-h-screen items-center justify-center text-2xl ${colorFondo}`}>Cargando…</main>;

  // Local con varios tótems: la primera vez, este equipo elige qué módulo es (queda guardado).
  if ((info.modulos || 1) > 1 && !(modulo >= 1 && modulo <= (info.modulos || 1))) {
    return (
      <div className="relative min-h-screen bg-[#0A0A0A]">
        <Fondo />
        <main className={`${contenedor} text-white`}>
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <h1 className="tt-display mb-3 text-6xl font-semibold">¿Qué módulo es este tótem?</h1>
            <p className="mb-10 max-w-3xl text-2xl text-white/65">Se elige una sola vez y queda guardado en este equipo. Cada módulo trabaja por separado.</p>
            <div className="flex flex-wrap justify-center gap-5">
              {Array.from({ length: info.modulos || 1 }).map((_, i) => (
                <button key={i} className={`${boton} !w-auto min-w-[16rem] justify-center`} onClick={() => elegirModulo(i + 1)}>Módulo {i + 1}</button>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  const total = info.productos.reduce((s, p) => s + (carrito[p.id] || 0) * p.price, 0);

  return (
    <div className="tt-raiz relative min-h-screen bg-[#0A0A0A]" data-tema={info.tema || undefined}>
    <Fondo />
    <Fiestas tema={info.tema || null} />
    <main className={`${contenedor} select-none ${colorFondo.replace("bg-[#0A0A0A] ", "")}`} style={{ touchAction: "manipulation" }}>
      <header className={`relative z-10 mb-6 flex items-center gap-6 ${info.tema === "navidad" ? "mt-16" : ""}`} onClick={() => {
        // Personal del local: 5 toques seguidos al nombre del negocio vuelven a pedir el código.
        const n = tocesLogo + 1; setTocesLogo(n);
        setTimeout(() => setTocesLogo(0), 3000);
        if (n >= 5) { try { localStorage.removeItem("totem_codigo"); localStorage.removeItem("totem_modulo"); } catch { /* */ } setModulo(0); setEscrito(""); setCodigo(""); inicio(); }
      }}>
        {info.negocio.logo_url && (
          // El logo del negocio va sobre un cuadro claro: muchos logos son oscuros y se perderían sobre el negro.
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={info.negocio.logo_url} alt={info.negocio.name} className="h-20 w-20 rounded-3xl bg-white object-contain p-2" />
        )}
        <p className="tt-mono text-lg uppercase tracking-[0.16em] text-white/60">{info.negocio.name}{(info.modulos || 1) > 1 && modulo ? ` · Módulo ${modulo}` : ""}</p>
        {info.tema && !(info.tema === "ano_nuevo" && pantalla === "inicio") && <p className={`tt-fiestas tt-mono ml-auto uppercase tracking-[0.16em] ${info.tema === "ano_nuevo" ? "tt-display text-4xl font-bold" : "text-lg"}`}>· {textoFiestas(info.tema)} ·</p>}
      </header>

      {pantalla === "inicio" && (
        <section className="grid flex-1 items-center gap-x-20 gap-y-8 md:grid-cols-[1fr_1.1fr]">
          <div>
            {info.tema === "ano_nuevo"
              ? <p className="tt-display tt-brillo mb-4 text-7xl font-bold leading-tight">¡Feliz 2027!</p>
              : <p className="tt-mono mb-4 text-lg uppercase tracking-[0.16em] text-white/60">Autoatención</p>}
            <h1 className="tt-display text-8xl font-semibold leading-[1.02] tracking-tight">Bienvenido.</h1>
            <p className="tt-display mt-5 text-5xl font-medium leading-tight text-white/60">¿Cómo te podemos ayudar?</p>
          </div>
          <div className="space-y-4">
            <button className={boton} onClick={() => { setModo("llegue"); setPantalla("codigo"); }}><Opcion n="01" t="Tengo hora" d="Avisa que llegaste con tu código" /></button>
            <button className={boton} onClick={() => setPantalla("nohora")}><Opcion n="02" t="No tengo hora" d="Reserva aquí o desde tu celular" /></button>
            <button className={boton} onClick={() => { setModo("pagar"); setPantalla("codigo"); }}><Opcion n="03" t="Quiero pagar" d="Con tarjeta, desde tu celular o en caja" /></button>
            {info.productos.length > 0 && <button className={boton} onClick={() => setPantalla("productos")}><Opcion n="04" t="Comprar un producto" d="Bebidas, energéticas y más" /></button>}
            {info.info.length > 0 && <button className={boton} onClick={() => setPantalla("info")}><Opcion n="05" t="Cursos, promociones y planes" d="Conoce lo que tenemos para ti" /></button>}
            {(info.whatsapp || info.web) && <button className={boton} onClick={() => setPantalla("contacto")}><Opcion n={info.info.length > 0 ? "06" : "05"} t="Contáctanos" d="WhatsApp y página web con un QR" /></button>}
          </div>
        </section>
      )}

      {pantalla === "codigo" && (
        <section className="flex flex-1 flex-col">
          {volver}
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-2">
            <div>
              <h2 className="tt-display mb-3 text-6xl font-semibold">{modo === "pagar" ? "Escribe tu código para pagar" : "Escribe tu código"}</h2>
              <p className="mb-8 text-2xl text-white/65">{modo === "pagar" ? "Son 5 letras o números. Después podrás pagar con tarjeta, desde tu celular o en caja: si eliges caja, le avisamos al equipo para que te atienda." : "Son 5 letras o números. Es tu código personal: lo ves al confirmar tu reserva. Si eres socio de una membresía, usa tu código de socio (6)."}</p>
              <div className="mb-8 flex gap-4">
                {Array.from({ length: modo === "llegue" && code.length >= 5 ? 6 : 5 }).map((_, i) => (
                  <div key={i} className="flex h-28 w-24 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-6xl font-semibold">{code[i] || ""}</div>
                ))}
              </div>
              {msg && <p className={`mb-6 ${aviso}`}>{msg}</p>}
              {sinCita ? (
                // Sin cita para cobrar o avisar: el flujo no se cierra. Primero revisar el código; al pagar, también avisar al equipo.
                <div className={`${caja} p-6`}>
                  <p className="tt-display text-3xl font-semibold">{sinCita === "pagada" ? "Tu cita de hoy ya aparece pagada" : "No encontramos una cita de hoy con ese código"}</p>
                  <p className="mt-2 text-2xl text-white/65">{sinCita === "pagada" ? "Si necesitas pagar otra cosa, avisa al equipo." : `Revisa que esté bien escrito.${parecidos(code)}`}</p>
                  {sinCita === "sin" && <button className={`${principal} mt-5`} onClick={() => { setSinCita(false); setCode(""); }}>Corregir mi código</button>}
                  {modo === "pagar" && <button className={`${sinCita === "sin" ? secundario : principal} mt-3`} disabled={cargando} onClick={() => pedirPagar()}>Avisar al equipo que quiero pagar</button>}
                  {sinCita === "sin" && <button className={`${secundario} mt-3`} disabled={cargando} onClick={() => { setSinCita(false); abrirVinculo(); }}>Ver mi código con mi celular</button>}
                  <button className={`${secundario} mt-3`} onClick={() => { setSinCita(false); setPantalla("nohora"); }}>No tengo hora · Reservar</button>
                </div>
              ) : (
                <>
                  <button className={principal} disabled={!(code.length === 5 || (modo === "llegue" && code.length === 6)) || cargando} onClick={() => buscar()}>{cargando ? "Buscando…" : "Continuar"}</button>
                  <button className={`${secundario} mt-4`} disabled={cargando} onClick={abrirVinculo}>No recuerdo mi código · Verlo con mi celular</button>
                </>
              )}
            </div>
            <Teclado onTecla={(k) => { setMsg(""); setSinCita(false); setCode((c) => (c.length < (modo === "llegue" ? 6 : 5) ? c + k : c)); }} onBorrar={() => { setSinCita(false); setCode((c) => c.slice(0, -1)); }} />
          </div>
        </section>
      )}

      {pantalla === "vincular" && vinculo && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => { setVinculo(null); setPantalla("codigo"); }} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Escribir mi código</button>
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-[auto_1fr]">
            <Qr valor={vinculo.url} tamano={400} />
            <div>
              {!vinculo.code ? (
                <>
                  <h2 className="tt-display mb-4 text-6xl font-semibold">Ve tu código desde tu celular</h2>
                  <ol className="max-w-2xl space-y-3 text-2xl text-white/75">
                    <li><span className="tt-mono mr-3 text-white/40">01</span>Abre la cámara de tu celular y apunta a este código.</li>
                    <li><span className="tt-mono mr-3 text-white/40">02</span>Escribe el correo con el que reservaste.</li>
                    <li><span className="tt-mono mr-3 text-white/40">03</span>Te mostramos tu código y puedes elegir «Ir a pagar».</li>
                  </ol>
                  <p className="mt-6 text-lg text-white/50">Esta pantalla avanza sola cuando termines.</p>
                </>
              ) : (
                <>
                  <p className="tt-mono mb-3 text-lg uppercase tracking-[0.16em] text-white/50">{vinculo.nombre ? `Hola, ${vinculo.nombre}` : "Te encontramos"}</p>
                  <h2 className="tt-display mb-5 text-6xl font-semibold">Tu código</h2>
                  <div className="mb-6 flex gap-3">
                    {vinculo.code.split("").map((ch, i) => <div key={i} className="flex h-24 w-20 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-5xl font-semibold">{ch}</div>)}
                  </div>
                  <p className="mb-6 max-w-2xl text-2xl text-white/70">En tu celular elige «Ir a pagar» o «Avisar que llegué», o sigue aquí en la pantalla.</p>
                  <button className={`${principal} max-w-xl`} disabled={cargando} onClick={async () => { const c = vinculo.code!; setVinculo(null); setCode(c); await buscar(c); }}>Continuar aquí</button>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {pantalla === "cita" && (
        <section className="flex flex-1 flex-col">
          {volver}
          <h2 className="tt-display mb-6 text-6xl font-semibold">{citas.length > 1 ? "Encontramos estas citas" : "Esta es tu cita"}</h2>
          {msg && <p className={`mb-6 ${aviso}`}>{msg}</p>}
          {/* Varias citas con el mismo profesional (o varias personas que pagan juntas): un solo cobro. Cada persona queda con su propia venta. */}
          {modo === "pagar" && (info.pagoTerminal || info.pagoQr || info.pagoEfectivo) && (() => {
            const mismoPro = citas.every((x) => x.barberId && x.barberId === citas[0].barberId && (x.saldo || 0) > 0);
            const juntas = (citas.length > 1 && mismoPro) || (otros.length > 0 && citas.some((x) => x.barberId === citas[0].barberId && (x.saldo || 0) > 0));
            const principales = mismoPro ? citas : citas.filter((x) => x.barberId === citas[0].barberId && (x.saldo || 0) > 0);
            const ids = principales.map((x) => x.id);
            const otrosPay = otros.map((o) => ({ code: o.code, appointmentIds: o.citas.map((x) => x.id) }));
            const todas = [...principales, ...otros.flatMap((o) => o.citas)];
            const m = mediosDelTotem(todas);
            return (
              <>
                {juntas && (
                  <div className={`${caja} mb-5 grid items-center gap-x-12 gap-y-6 border-white/30 p-8 md:grid-cols-[1fr_1.2fr]`}>
                    <div>
                      <p className="tt-mono mb-2 text-lg uppercase tracking-[0.16em] text-white/50">{otros.length > 0 ? "Pagan juntos" : "Paga todo junto"}</p>
                      <p className="tt-display text-7xl font-semibold">{plata(todas.reduce((s, x) => s + (x.saldo || 0), 0))}</p>
                      {otros.length > 0
                        ? <ul className="mt-3 space-y-1 text-2xl text-white/70">{[{ cliente: principales[0]?.cliente, citas: principales }, ...otros].map((g, i) => <li key={i}>{g.cliente}: {g.citas.map((x) => x.servicio).join(" + ")} · {plata(g.citas.reduce((s, x) => s + (x.saldo || 0), 0))}</li>)}</ul>
                        : <p className="mt-3 text-2xl text-white/70">{principales.map((x) => x.servicio).join(" + ")}</p>}
                      <p className="mt-1 text-xl text-white/55">con {citas[0].profesional || "tu profesional"}{otros.length > 0 ? " · cada persona queda con su propia boleta y venta" : ""}</p>
                      {otros.length > 0 && <button className="tt-mono mt-4 rounded-xl border border-white/15 px-5 py-3 text-base uppercase tracking-[0.12em] text-white/70" onClick={() => setOtros([])}>Quitar a la otra persona</button>}
                    </div>
                    <div className="space-y-4">
                      {info.pagoTerminal && (info.tarjetaElige ? (
                        <div className="grid grid-cols-2 gap-4 empty:hidden">
                          {m.debito && <button className={principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoTerminal(citas[0], "debito", ids, pr, otrosPay))}>{cargando ? "Enviando…" : "Pagar todo con débito"}</button>}
                          {m.credito && <button className={principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoTerminal(citas[0], "credito", ids, pr, otrosPay))}>{cargando ? "Enviando…" : "Pagar todo con crédito"}</button>}
                        </div>
                      ) : m.debito && <button className={principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoTerminal(citas[0], "debito", ids, pr, otrosPay))}>{cargando ? "Enviando a la máquina…" : "Pagar todo con tarjeta aquí"}</button>)}
                      {info.pagoQr && m.qr && <button className={info.pagoTerminal ? secundario : principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoQr(citas[0], ids, pr, otrosPay))}>{cargando ? "Creando QR…" : "Pagar todo desde mi celular (QR)"}</button>}
                      {info.pagoEfectivo && m.efectivo && <button className={m.limitado ? principal : secundario} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoEfectivo(citas[0], ids, pr, otrosPay))}>Pagar todo en efectivo</button>}
                      {m.limitado && (m.transferencia || !info.pagoEfectivo) && <button className={info.pagoEfectivo ? secundario : principal} disabled={cargando} onClick={() => pedirPagar()}>{textoCaja(m, !!info.pagoEfectivo)}</button>}
                      {m.limitado && <p className="text-center text-xl text-white/70">Con tu promoción se paga solo con {[m.efectivo && "efectivo", m.transferencia && "transferencia", m.debito && "débito", m.credito && "crédito"].filter(Boolean).join(" o ")}.</p>}
                    </div>
                  </div>
                )}
                {otros.length === 0 && citas.some((x) => x.barberId && (x.saldo || 0) > 0) && (
                  <button className={`${secundario} mb-5`} onClick={() => { setMsg(""); setCodigoOtro(""); setPantalla("otro"); }}>Pagar junto con otra persona (otro código)</button>
                )}
              </>
            );
          })()}
          {modo === "pagar" && citas.some((x) => (x.saldo || 0) > 0 && !x.promo) && (
            <button className={`${secundario} mb-5`} onClick={() => { setMsg(""); setPromoEscrita(""); setPantalla("cupon"); }}>Tengo un código de promoción</button>
          )}
          {modo === "pagar" && promoPuesta && citas.some((x) => x.promo?.codigo === promoPuesta) && (
            <button className={`${secundario} mb-5`} disabled={cargando} onClick={() => aplicarPromo(promoPuesta, true)}>Quitar el código {promoPuesta}</button>
          )}
          <div className="space-y-5">
            {citas.map((c) => (
              <div key={c.id} className={`${caja} grid items-center gap-x-12 gap-y-6 p-8 md:grid-cols-[1fr_1.2fr]`}>
                <div>
                  {c.fecha && <p className="mb-2 text-2xl font-semibold text-white">{new Date(`${c.fecha}T12:00:00`).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })} (modo pruebas)</p>}
                  <p className="tt-display text-8xl font-semibold">{c.hora}</p>
                  <p className="mt-3 text-3xl font-semibold">{c.servicio}</p>
                  <p className="mt-1 text-2xl text-white/65">con {c.profesional || "tu profesional"} · {c.cliente}</p>
                  {modo === "pagar" && (c.saldo || 0) > 0 && <p className="tt-display mt-4 text-6xl font-semibold">{plata(c.saldo || 0)}</p>}
                  {modo === "pagar" && c.promo && c.promo.descuento > 0 && <p className="mt-2 inline-block rounded-xl bg-white px-4 py-2 text-xl font-bold text-[#0A0A0A]">{c.promo.codigo}: descuento de {plata(c.promo.descuento)}</p>}
                </div>
                <div>
                  {modo === "pagar"
                    ? <div className="space-y-4">
                        {(() => { const m = mediosDelTotem([c]); const caja = m.limitado ? (m.transferencia || !info.pagoEfectivo) : !info.pagoEfectivo; const conOtros = (info.pagoQr || info.pagoTerminal) && !m.limitado; return (<>
                          {info.pagoTerminal && (info.tarjetaElige ? (
                            <div className="grid grid-cols-2 gap-4 empty:hidden">
                              {m.debito && <button className={principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoTerminal(c, "debito", undefined, pr))}>{cargando ? "Enviando…" : "Pagar con débito"}</button>}
                              {m.credito && <button className={principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoTerminal(c, "credito", undefined, pr))}>{cargando ? "Enviando…" : "Pagar con crédito"}</button>}
                            </div>
                          ) : m.debito && <button className={principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoTerminal(c, "debito", undefined, pr))}>{cargando ? "Enviando a la máquina…" : "Pagar con tarjeta aquí"}</button>)}
                          {info.pagoQr && m.qr && <button className={info.pagoTerminal ? secundario : principal} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoQr(c, undefined, pr))}>{cargando ? "Creando QR…" : "Pagar desde mi celular (QR)"}</button>}
                          {info.pagoEfectivo && m.efectivo && <button className={m.limitado ? principal : secundario} disabled={cargando} onClick={() => conUpsell((pr) => crearPagoEfectivo(c, undefined, pr))}>Pagar en efectivo</button>}
                          {caja && <button className={conOtros || (m.limitado && info.pagoEfectivo) ? secundario : principal} disabled={cargando} onClick={() => pedirPagar()}>{m.limitado ? textoCaja(m, !!info.pagoEfectivo) : conOtros ? "Prefiero pagar en caja (avisamos al equipo)" : "Quiero pagar en caja (avisamos al equipo)"}</button>}
                          {m.limitado && <p className="text-center text-xl text-white/70">Con tu promoción se paga solo con {[m.efectivo && "efectivo", m.transferencia && "transferencia", m.debito && "débito", m.credito && "crédito"].filter(Boolean).join(" o ")}.</p>}
                        </>); })()}
                        {!c.completada && <button className={secundario} disabled={cargando} onClick={() => abrirServicios(c)}>{cargando ? "Cargando…" : "Agregar o cambiar servicio"}</button>}
                        {!info.pagoEfectivo && <p className="pt-1 text-center text-xl text-white/60">Si pagas en caja, le avisamos a {c.profesional || "tu profesional"} y al equipo para que te atiendan.</p>}
                      </div>
                    : c.llego
                      ? <p className="rounded-2xl bg-white/10 p-5 text-center text-2xl text-white">Ya avisamos que llegaste</p>
                      : <div>
                          <button className={principal} disabled={cargando} onClick={() => llegue(c)}>Ya llegué</button>
                          <p className="mt-4 text-center text-xl text-white/60">Al tocar «Ya llegué» le avisamos a {c.profesional || "tu profesional"} que estás aquí.</p>
                          <p className="mt-2 text-center text-xl text-white/45">¿Prefieres pagar ahora? Toca «Inicio» y elige «Quiero pagar». También puedes pagar al terminar.</p>
                        </div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {pantalla === "cupon" && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => { setMsg(""); setPantalla("cita"); }} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Volver a mi cita</button>
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-2">
            <div>
              <h2 className="tt-display mb-3 text-6xl font-semibold">Tu código de promoción</h2>
              <p className="mb-8 text-2xl text-white/65">Escríbelo sin espacios ni guiones. El descuento se aplica solo.</p>
              <div className="mb-8 flex min-h-[7rem] items-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-6 text-5xl font-semibold tracking-widest">{promoEscrita}</div>
              {msg && <p className={`mb-6 ${aviso}`}>{msg}</p>}
              <button className={principal} disabled={promoEscrita.length < 3 || cargando} onClick={() => aplicarPromo(promoEscrita)}>{cargando ? "Revisando…" : "Aplicar código"}</button>
            </div>
            <Teclado todas onTecla={(k) => { setMsg(""); setPromoEscrita((c) => (c.length < 30 ? c + k : c)); }} onBorrar={() => setPromoEscrita((c) => c.slice(0, -1))} />
          </div>
        </section>
      )}

      {pantalla === "otro" && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => { setMsg(""); setPantalla("cita"); }} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Volver a mi cita</button>
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-2">
            <div>
              <h2 className="tt-display mb-3 text-6xl font-semibold">Código de la otra persona</h2>
              <p className="mb-8 text-2xl text-white/65">Escribe el código de la persona que paga junto contigo. Hacen un solo cobro, pero cada una queda con su propia venta y su propia boleta.</p>
              <div className="mb-8 flex gap-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex h-28 w-24 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-6xl font-semibold">{codigoOtro[i] || ""}</div>
                ))}
              </div>
              {msg && <p className={`mb-6 ${aviso}`}>{msg}</p>}
              <button className={principal} disabled={codigoOtro.length !== 5 || cargando} onClick={agregarOtraPersona}>{cargando ? "Buscando…" : "Agregar al pago"}</button>
            </div>
            <Teclado onTecla={(k) => { setMsg(""); setCodigoOtro((c) => (c.length < 5 ? c + k : c)); }} onBorrar={() => setCodigoOtro((c) => c.slice(0, -1))} />
          </div>
        </section>
      )}

      {pantalla === "upsell" && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => { pendienteRef.current = null; setPantalla("cita"); }} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Volver a mi cita</button>
          <h2 className="tt-display mb-2 text-6xl font-semibold">¿Deseas agregar algo extra?</h2>
          <p className="mb-6 text-2xl text-white/65">Una bebida o un producto para tu cabello: tócalo y se suma a tu pago. Si no, sigue con «No, gracias».</p>
          <div className="grid gap-4 pb-6 md:grid-cols-2">
            {extras.map((p) => (
              <div key={p.id} className={`${caja} flex items-center justify-between gap-4 p-5`}>
                <div className="min-w-0"><p className="truncate text-3xl font-bold">{p.name}</p><p className="text-2xl text-white/65">{plata(p.price)}</p></div>
                <div className="flex items-center gap-4">
                  <button className="h-16 w-16 rounded-xl border border-white/20 bg-white/[0.08] text-4xl font-bold active:bg-white/15" onClick={() => setExtra((c) => ({ ...c, [p.id]: Math.max(0, (c[p.id] || 0) - 1) }))}>−</button>
                  <span className="w-10 text-center text-4xl font-semibold">{extra[p.id] || 0}</span>
                  <button className="h-16 w-16 rounded-xl border border-white/20 bg-white/[0.08] text-4xl font-bold active:bg-white/15" onClick={() => setExtra((c) => ({ ...c, [p.id]: Math.min(5, (c[p.id] || 0) + 1) }))}>+</button>
                </div>
              </div>
            ))}
          </div>
          <div className="sticky bottom-0 mt-auto space-y-3 bg-[#0A0A0A] pt-4">
            {extras.some((p) => (extra[p.id] || 0) > 0) && (
              <button className={principal} onClick={() => seguirDelUpsell(true)}>Agregar y pagar · {plata(extras.reduce((n, p) => n + (extra[p.id] || 0) * p.price, 0))} de extras</button>
            )}
            <button className={`${extras.some((p) => (extra[p.id] || 0) > 0) ? secundario : principal} !py-10 !text-5xl !font-bold`} onClick={() => seguirDelUpsell(false)}>No, gracias. Deseo pagar</button>
          </div>
        </section>
      )}

      {pantalla === "servicios" && svcCita && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => { setMsg(""); setPantalla("cita"); }} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Volver a mi cita</button>
          <h2 className="tt-display mb-2 text-6xl font-semibold">Tu servicio</h2>
          <p className="mb-6 text-2xl text-white/65">Toca los servicios que quieres. Puedes agregar uno más (por ejemplo, cejas) o cambiar el que reservaste.</p>
          {msg && <p className={`mb-5 ${aviso}`}>{msg}</p>}
          <div className="grid gap-4 pb-6 md:grid-cols-2">
            {svcLista.map((s) => {
              const on = svcSel.includes(s.id);
              return (
                <button key={s.id} onClick={() => setSvcSel((l) => (l.includes(s.id) ? l.filter((x) => x !== s.id) : [...l, s.id].slice(0, 6)))}
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-5 text-left transition active:scale-[0.995] ${on ? "border-white bg-white text-[#0A0A0A]" : "border-white/[0.12] bg-white/[0.04]"}`}>
                  <span className="min-w-0"><span className="block truncate text-3xl font-bold">{s.name}</span><span className={`block text-2xl ${on ? "text-black/60" : "text-white/65"}`}>{plata(s.price)}{s.duration ? ` · ${s.publicDuration ?? s.duration} min` : ""}</span></span>
                  <span aria-hidden className="text-4xl">{on ? "✓" : "+"}</span>
                </button>
              );
            })}
          </div>
          <div className="sticky bottom-0 mt-auto bg-[#0A0A0A] pt-4">
            <button className={principal} disabled={svcSel.length === 0 || cargando} onClick={guardarServicios}>
              {cargando ? "Guardando…" : svcSel.length ? `Confirmar · ${plata(svcLista.filter((s) => svcSel.includes(s.id)).reduce((n, s) => n + s.price, 0))}` : "Elige un servicio"}
            </button>
          </div>
        </section>
      )}

      {pantalla === "nohora" && (
        <section className="flex flex-1 flex-col">
          {volver}
          <h2 className="tt-display mb-2 text-6xl font-semibold">Reserva tu hora</h2>
          <p className="mb-8 text-2xl text-white/65">Elige cómo prefieres hacerlo.</p>
          <div className="grid flex-1 items-stretch gap-6 md:grid-cols-2">
            {info.reservaPantalla && (
              <button className={`${caja} flex flex-col items-start justify-between gap-6 p-10 text-left active:bg-white/10`} onClick={() => setPantalla("reservar")}>
                <span><span className="tt-display block text-5xl font-semibold">Reservar en esta pantalla</span><span className="mt-4 block text-2xl text-white/65">Elige tu servicio y te asignamos el primer profesional disponible, o escoge con quién atenderte.</span></span>
                <span aria-hidden className="text-5xl text-white/40">→</span>
              </button>
            )}
            {info.reserva && (
              <div className={`${caja} flex items-center gap-8 p-10`}>
                <Qr valor={info.reserva} tamano={300} />
                <div><p className="tt-display text-4xl font-semibold">Reservar desde tu celular</p><p className="mt-3 text-2xl text-white/65">Abre la cámara de tu celular y apunta al código. También parte con el primer profesional disponible, y puedes elegir otro.</p></div>
              </div>
            )}
          </div>
        </section>
      )}

      {pantalla === "reservar" && info.reservaPantalla && (
        <section className="flex flex-1 flex-col">
          <div className="mb-4 flex gap-4"><button onClick={() => setPantalla("nohora")} className="rounded-xl border border-white/[0.12] bg-white/[0.04] px-6 py-4 text-xl font-semibold">← Atrás</button><button onClick={inicio} className="rounded-xl border border-white/[0.12] bg-white/[0.04] px-6 py-4 text-xl font-semibold">Ir al inicio</button></div>
          <iframe src={info.reservaPantalla} title="Reservar" className="w-full flex-1 rounded-3xl bg-white" style={{ minHeight: "60vh" }} />
        </section>
      )}

      {pantalla === "pagoterm" && pagoTerm && (
        // La gente se quedaba mirando la pantalla: se muestra lo mismo que sale en la máquina y una flecha hacia abajo, donde está.
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="grid w-full items-center gap-x-16 gap-y-6 md:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="tt-mono mb-3 text-lg uppercase tracking-[0.16em] text-white/50">Pago con tarjeta</p>
              <p className="tt-display mb-5 text-9xl font-semibold">{plata(pagoTerm.monto)}</p>
              <h2 className="tt-display mb-4 text-5xl font-semibold">Ahora paga en la máquina de abajo{pagoTerm.profesional ? ` (la de ${pagoTerm.profesional})` : ""}</h2>
              <p className="text-2xl text-white/70">En la máquina toca «Tarjetas» y pasa o acerca tu tarjeta. Esta pantalla se actualiza sola.</p>
              {pagoTerm.abono > 0 && <p className="mt-3 text-xl text-white/60">Ya descontamos tu abono de {plata(pagoTerm.abono)}.</p>}
              {msg && <p role="alert" className="mt-6 rounded-2xl bg-red-500/15 p-5 text-2xl text-red-300">{msg}</p>}
              <button onClick={cancelarPagoTerminal} className="tt-mono mt-8 rounded-xl border border-white/15 px-6 py-3 text-base uppercase tracking-[0.12em] text-white/70">Cancelar</button>
              <div className="mt-8">
                <p className="mb-3 text-xl text-white/60">¿La máquina no te pide la tarjeta?</p>
                <button onClick={limpiarFilaPos} disabled={cargando} className={secundario}>{cargando ? "Limpiando…" : "Limpiar fila de POS"}</button>
              </div>
            </div>
            <div className="flex flex-col items-center">
              <MaquinaPos monto={plata(pagoTerm.monto)} />
              <div aria-hidden className="mt-4 flex flex-col items-center text-white" style={{ animation: "ttFlecha 1.1s ease-in-out infinite" }}>
                <p className="tt-display text-3xl font-bold">La máquina está aquí abajo</p>
                <svg className="h-28 w-28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v17M5 13l7 7 7-7" /></svg>
              </div>
              <style>{`@keyframes ttFlecha { 0%,100% { transform: translateY(0) } 50% { transform: translateY(18px) } }`}</style>
            </div>
          </div>
        </section>
      )}

      {pantalla === "efectivo" && pagoEfe && (
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="tt-mono mb-4 text-lg uppercase tracking-[0.16em] text-white/50">Pago en efectivo</p>
          <p className="tt-display mb-6 text-9xl font-semibold">{plata(pagoEfe.monto)}</p>
          <h2 className="tt-display mb-4 max-w-5xl text-5xl font-semibold">Entrega el dinero a {pagoEfe.profesional || "quien te atendió"}</h2>
          <p className="max-w-3xl text-2xl text-white/60">Cuando confirme que lo recibió, esta pantalla se actualiza sola. Ya le avisamos en su celular.</p>
          <div className="mt-10 h-3 w-3 rounded-full bg-white/60" style={{ animation: "ttPulse 2.2s infinite" }} />
          <button onClick={cancelarPagoEfectivo} className="tt-mono mt-12 rounded-xl border border-white/15 px-6 py-3 text-base uppercase tracking-[0.12em] text-white/70">Cancelar</button>
        </section>
      )}

      {pantalla === "pagoqr" && pagoQr && (
        <section className="flex flex-1 flex-col">
          {volver}
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-[auto_1fr]">
            <Qr valor={pagoQr.url} tamano={420} />
            <div>
              <h2 className="tt-display mb-3 text-6xl font-semibold">Paga con tu celular</h2>
              <p className="tt-display mb-6 text-7xl font-semibold">{plata(pagoQr.monto)}</p>
              <p className="max-w-2xl text-2xl text-white/75">Abre la cámara de tu celular, apunta al código y paga con Mercado Pago. Esta pantalla se actualiza sola cuando se confirme.</p>
              {pagoQr.abono > 0 && <p className="mt-3 text-xl text-white/60">Ya descontamos tu abono de {plata(pagoQr.abono)}.</p>}
              <p className="mt-6 text-lg text-white/50">El código vence en 10 minutos.</p>
            </div>
          </div>
        </section>
      )}

      {pantalla === "productos" && (
        <section className="flex flex-1 flex-col">
          {volver}
          <h2 className="tt-display mb-2 text-6xl font-semibold">¿Qué te llevas?</h2>
          <p className="mb-6 text-2xl text-white/65">Elige lo que quieres y paga aquí mismo, desde tu celular o en caja.</p>
          <div className="grid gap-4 pb-6 md:grid-cols-2">
            {info.productos.map((p) => (
              <div key={p.id} className={`${caja} flex items-center justify-between gap-4 p-5`}>
                <div className="min-w-0"><p className="truncate text-3xl font-bold">{p.name}</p><p className="text-2xl text-white/65">{plata(p.price)}</p></div>
                <div className="flex items-center gap-4">
                  <button className="h-16 w-16 rounded-xl border border-white/20 bg-white/[0.08] text-4xl font-bold active:bg-white/15" onClick={() => setCarrito((c) => ({ ...c, [p.id]: Math.max(0, (c[p.id] || 0) - 1) }))}>−</button>
                  <span className="w-10 text-center text-4xl font-semibold">{carrito[p.id] || 0}</span>
                  <button className="h-16 w-16 rounded-xl border border-white/20 bg-white/[0.08] text-4xl font-bold active:bg-white/15" onClick={() => setCarrito((c) => ({ ...c, [p.id]: Math.min(10, (c[p.id] || 0) + 1) }))}>+</button>
                </div>
              </div>
            ))}
          </div>
          {msg && <p className={`mb-4 ${aviso}`}>{msg}</p>}
          <div className="sticky bottom-0 mt-auto bg-[#0A0A0A] pt-4">
            <button className={principal} disabled={total === 0 || cargando} onClick={() => {
              setMsg("");
              // Solo consumibles (bebidas, energéticas…): son del estudio, no se pregunta por profesional. Con algún cosmético sí.
              const hayCosmetico = info.productos.some((p) => (carrito[p.id] || 0) > 0 && p.cosmetico);
              if (!hayCosmetico) { setVendedor({}); setPantalla("pagoprod"); } else { setVendedor(null); setPantalla("quien"); }
            }}>{total > 0 ? `Continuar · ${plata(total)}` : "Elige un producto"}</button>
          </div>
        </section>
      )}

      {pantalla === "quien" && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => setPantalla("productos")} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Mis productos</button>
          <div className="grid flex-1 items-start gap-x-16 gap-y-8 md:grid-cols-2">
            <div>
              <h2 className="tt-display mb-3 text-5xl font-semibold">¿Quién te atendió?</h2>
              <p className="mb-6 text-2xl text-white/65">La venta queda a nombre de esa persona. Si tienes cita hoy, escribe tu código; si no, elígela de la lista.</p>
              {msg && <p className={`mb-5 ${aviso}`}>{msg}</p>}
              <div className="mb-5 flex gap-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex h-20 w-[4.5rem] items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-5xl font-semibold">{codigoProd[i] || ""}</div>
                ))}
              </div>
              <button className={principal} disabled={codigoProd.length !== 5} onClick={() => { setVendedor({ code: codigoProd }); setPantalla("pagoprod"); }}>Continuar con mi código</button>
              {(info.profesionales || []).length > 0 && (
                <>
                  <p className="tt-mono mb-3 mt-8 text-lg uppercase tracking-[0.16em] text-white/50">O elige quién te atendió</p>
                  <div className="grid grid-cols-2 gap-3">
                    {(info.profesionales || []).map((p) => (
                      <button key={p.id} className={secundario} onClick={() => { setVendedor({ barberId: p.id, nombre: p.name }); setPantalla("pagoprod"); }}>{p.name}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <Teclado onTecla={(k) => { setMsg(""); setCodigoProd((c) => (c.length < 5 ? c + k : c)); }} onBorrar={() => setCodigoProd((c) => c.slice(0, -1))} />
          </div>
        </section>
      )}

      {pantalla === "pagoprod" && vendedor && (
        <section className="flex flex-1 flex-col">
          <button onClick={() => { setMsg(""); setPantalla(vendedor.code || vendedor.barberId ? "quien" : "productos"); }} className="tt-mono mb-6 self-start rounded-xl border border-white/[0.12] px-5 py-3 text-base uppercase tracking-[0.12em] text-white/60">← Cambiar</button>
          <div className="grid flex-1 items-center gap-x-16 gap-y-8 md:grid-cols-2">
            <div>
              <p className="tt-mono mb-3 text-lg uppercase tracking-[0.16em] text-white/50">{vendedor.nombre ? `Vendido por ${vendedor.nombre}` : vendedor.code ? `Con tu código ${vendedor.code}` : "Tu compra"}</p>
              <h2 className="tt-display mb-4 text-6xl font-semibold">Paga tus productos</h2>
              <p className="tt-display text-8xl font-semibold">{plata(total)}</p>
              <ul className="mt-6 space-y-1 text-2xl text-white/70">
                {info.productos.filter((p) => (carrito[p.id] || 0) > 0).map((p) => <li key={p.id}>{carrito[p.id]} × {p.name}</li>)}
              </ul>
            </div>
            <div className="space-y-4">
              {msg && <p className={aviso}>{msg}</p>}
              {info.pagoTerminal && (info.tarjetaElige ? (
                <div className="grid grid-cols-2 gap-4">
                  <button className={principal} disabled={cargando} onClick={() => crearPagoProducto("terminal", "debito")}>{cargando ? "Enviando…" : "Pagar con débito"}</button>
                  <button className={principal} disabled={cargando} onClick={() => crearPagoProducto("terminal", "credito")}>{cargando ? "Enviando…" : "Pagar con crédito"}</button>
                </div>
              ) : <button className={principal} disabled={cargando} onClick={() => crearPagoProducto("terminal")}>{cargando ? "Enviando a la máquina…" : "Pagar con tarjeta aquí"}</button>)}
              {info.pagoQr && <button className={info.pagoTerminal ? secundario : principal} disabled={cargando} onClick={() => crearPagoProducto("qr")}>{cargando ? "Creando QR…" : "Pagar desde mi celular (QR)"}</button>}
              <button className={(info.pagoQr || info.pagoTerminal) ? secundario : principal} disabled={cargando} onClick={pedirProductos}>Prefiero pagar en caja (avisamos al equipo)</button>
            </div>
          </div>
        </section>
      )}

      {pantalla === "contacto" && (
        <section className="flex flex-1 flex-col">
          {volver}
          <h2 className="tt-display mb-2 text-6xl font-semibold">Contáctanos</h2>
          <p className="mb-8 text-2xl text-white/65">Abre la cámara de tu celular y apunta al código.</p>
          <div className={`grid flex-1 items-stretch gap-6 ${info.whatsapp && info.web ? "md:grid-cols-2" : ""}`}>
            {info.whatsapp && (
              <div className={`${caja} flex flex-col items-center justify-center gap-6 p-10 text-center`}>
                <Qr valor={info.whatsapp} tamano={360} />
                <div><p className="tt-display text-4xl font-semibold">Escríbenos por WhatsApp</p><p className="mt-2 text-2xl text-white/65">Reservas, consultas y más.</p></div>
              </div>
            )}
            {info.web && (
              <div className={`${caja} flex flex-col items-center justify-center gap-6 p-10 text-center`}>
                <Qr valor={info.web} tamano={360} />
                <div><p className="tt-display text-4xl font-semibold">Nuestra página web</p><p className="mt-2 break-all text-2xl text-white/65">{info.web.replace(/^https?:\/\//, "")}</p></div>
              </div>
            )}
          </div>
        </section>
      )}

      {pantalla === "info" && (
        <section className="flex flex-1 flex-col">
          {volver}
          <h2 className="tt-display mb-6 text-6xl font-semibold">Cursos, promociones y planes</h2>
          <div className="grid gap-5 md:grid-cols-2">
            {info.info.map((s, i) => (
              <div key={i} className={`${caja} p-8`}>
                <p className="tt-display text-4xl font-semibold">{s.title}</p>
                <p className="mt-3 whitespace-pre-line text-2xl leading-relaxed text-white/75">{s.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {pantalla === "gracias" && (
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <svg className="mb-10 h-24 w-24 text-white" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 12.5l3 3 6-7" /></svg>
          <p className="tt-display max-w-5xl text-6xl font-semibold leading-snug">{gracias}</p>
          <button onClick={inicio} className="mt-12 rounded-xl border border-white/[0.12] bg-white/[0.04] px-10 py-5 text-2xl font-semibold">Listo</button>
        </section>
      )}
      <footer className="mt-8 flex items-center gap-4 pt-4">
        <span className="tt-mono text-sm uppercase tracking-[0.16em] text-white/35">Con tecnología de</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/Logo%20RE-BOOKING%20Oficial%2002.png" alt="re-booking" className="h-8 w-auto opacity-90" />
      </footer>
    </main>
    </div>
  );
}

// Dibujo de la máquina de tarjetas con lo mismo que muestra su pantalla, para que se entienda que hay que pagar ahí.
function MaquinaPos({ monto }: { monto: string }) {
  return (
    <div aria-hidden className="w-72 rounded-[2.2rem] bg-[#FFD500] p-3 shadow-2xl">
      <div className="mx-auto mb-2 h-3 w-24 rounded-full bg-black/25" />
      <div className="overflow-hidden rounded-[1.4rem] bg-[#F4F5F7] text-[#1F2430]">
        <div className="h-4 bg-[#FFD500]" />
        <div className="px-4 pb-5 pt-3 text-center">
          <p className="text-left text-2xl leading-none text-[#555]">←</p>
          <p className="mt-1 text-4xl font-medium">{monto.replace("$", "$ ")}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white px-2 py-5 shadow ring-4 ring-[#009EE3]" style={{ animation: "ttPulse 1.6s infinite" }}>
              <svg className="mx-auto h-9 w-9 text-[#009EE3]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19" /></svg>
              <p className="mt-2 text-lg font-semibold">Tarjetas</p>
            </div>
            <div className="rounded-xl bg-white px-2 py-5 shadow">
              <svg className="mx-auto h-9 w-9 text-[#009EE3]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM14 14h2v2h-2z" /></svg>
              <p className="mt-2 text-lg font-semibold">Código QR</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TotemPage() {
  return <Suspense fallback={null}><Totem /></Suspense>;
}
