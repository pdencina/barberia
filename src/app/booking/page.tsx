"use client";
import { HEARD_FROM } from "@/lib/heard-from";
import { iniciarMedicion, pasoReserva } from "@/lib/booking-events-client";
import { varianteEntrada, type Variante } from "@/lib/variante-entrada";
import EntradaRapida from "@/components/booking/entrada-rapida";

import { calcularAbono } from "@/lib/deposit-calc";
import { resumenAbono } from "@/lib/resumen-abono";
import { DesgloseAbono } from "@/components/booking/desglose-abono";
import { useState, useEffect, useRef } from "react";
import ResenasCarrusel from "@/components/booking/resenas-carrusel";
import BusinessProfile, { type BusinessInfo } from "@/components/booking/business-profile";
import { AyudaWhatsapp } from "@/components/booking/ayuda-whatsapp";
import TimeFirstFlow, { type TimePick } from "@/components/booking/time-first-flow";
import { formatCurrency } from "@/lib/utils";
import { SuccessMark } from "@/components/ui/empty-state";
import MetaPixel from "@/components/meta-pixel";
import { track, eventId } from "@/lib/meta-pixel";
import { textoPoliticaAbono } from "@/lib/deposit-policy";
import { applyColorTheme, clearColorTheme, isAppTheme, isDarkTheme } from "@/lib/themes";
import { esHexAcento, variablesDeAcento } from "@/lib/accent";
import { FormasFlotantes } from "@/components/booking/formas-flotantes";
import { cssMedidas, normalizarDiseno, normalizarPorPantalla, type DisenoAgenda, type DisenoPorPantalla } from "@/lib/diseno-agenda";
import { TarjetasProfesionales } from "@/components/booking/tarjetas-profesionales";

interface Service {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration: number;       // la de la agenda
  publicDuration?: number; // la que ve el cliente
  imageUrl?: string | null;
}

interface Barber {
  id: string;
  name: string;
  avatar_url: string | null;
  bio: string | null;
  specialties: string[] | null;
  intro_video_url: string | null;
  years_experience: number | null;
  booking_slug?: string | null;
}

type Step = "barber" | "service" | "datetime" | "details" | "confirmed";

// Online payment button on the booking confirmation screen. Off for now (clients pay
// in the shop); set to true to re-enable.
const ONLINE_PAYMENT_ON_CONFIRM = false;

// Origen de la reserva (anuncios / link de la biografia): el link trae utm_* y fbclid. Se guardan en el navegador al
// entrar y se mandan al reservar; el servidor solo los guarda si el negocio activo el seguimiento (migracion 112).
const AD_STORAGE_KEY = "rb_ad_attr";
const AD_DAYS = 30;
const AD_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "fbclid"];
function captureAdParams() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    for (const k of AD_PARAMS) { const v = sp.get(k); if (v) found[k] = v.slice(0, 200); }
    // Links del agente de WhatsApp: re-booking.cl/<negocio>/whatsapp y re-booking.cl/<negocio>/<profesional>-whatsapp.
    // Cuentan como origen «whatsapp» (para medir cuántos reservan con la autoatención) sin ensuciar el link con parámetros.
    const partes = window.location.pathname.split("/").filter(Boolean);
    if (!found.utm_source && partes.length === 2 && (partes[1] === "whatsapp" || partes[1].endsWith("-whatsapp"))) { found.utm_source = "whatsapp"; found.utm_medium = "agente"; }
    if (!Object.keys(found).length) return; // sin parametros nuevos: se conserva lo ya guardado en esta visita
    // Un fbclid solo (sin utm) no borra un origen con etiquetas que ya estaba guardado.
    if (!found.utm_source && !found.utm_campaign && readAdParams()?.utm_source) return;
    found.landing = window.location.pathname.slice(0, 120);
    found.landing_at = new Date().toISOString();
    const json = JSON.stringify(found);
    try { window.sessionStorage.setItem(AD_STORAGE_KEY, json); } catch {}
    // El origen se recuerda 30 días: la persona puede cerrar la pestaña y reservar otro día. Cookie propia (respaldo) + almacenamiento local.
    try { window.localStorage.setItem(AD_STORAGE_KEY, json); } catch {}
    try { document.cookie = `${AD_STORAGE_KEY}=${encodeURIComponent(json)}; Max-Age=${AD_DAYS * 86400}; Path=/; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`; } catch {}
  } catch { /* navegador sin almacenamiento: simplemente no se guarda el origen */ }
}
function readAdParams(): Record<string, string> | null {
  const valido = (raw: string | null): Record<string, string> | null => {
    if (!raw) return null;
    try {
      const o = JSON.parse(raw);
      const t = Date.parse(o?.landing_at || "");
      if (Number.isFinite(t) && Date.now() - t > AD_DAYS * 86400000) return null; // pasaron más de 30 días
      return o && typeof o === "object" ? o : null;
    } catch { return null; }
  };
  try { const a = valido(window.sessionStorage.getItem(AD_STORAGE_KEY)); if (a) return a; } catch {}
  try { const a = valido(window.localStorage.getItem(AD_STORAGE_KEY)); if (a) return a; } catch {}
  try {
    const m = document.cookie.match(new RegExp("(?:^|; )" + AD_STORAGE_KEY + "=([^;]*)"));
    return m ? valido(decodeURIComponent(m[1])) : null;
  } catch { return null; }
}

// Aspecto del negocio (tema y color principal) recordado de la visita anterior: se aplica de inmediato, antes de que cargue la página,
// para que no se vea un instante el blanco con turquesa de siempre. La primera vez (sin recuerdo) la página espera unos instantes a tener los datos.
const LOOK_PREFIX = "rb_look_";
function slugDeLaRuta(): string {
  const partes = window.location.pathname.split("/").filter(Boolean);
  return (new URLSearchParams(window.location.search).get("tenant") || (partes[0] && partes[0] !== "booking" ? decodeURIComponent(partes[0]) : "")).toLowerCase();
}
const SCRIPT_LOOK = `(function(){try{var q=new URLSearchParams(location.search),p=location.pathname.split("/").filter(Boolean),s=(q.get("tenant")||(p[0]&&p[0]!=="booking"?decodeURIComponent(p[0]):"")).toLowerCase();if(!s)return;var raw=localStorage.getItem("${LOOK_PREFIX}"+s);if(!raw)return;var l=JSON.parse(raw),r=document.documentElement;if(l.theme){r.classList.toggle("dark",!!l.dark);r.dataset.colorTheme=l.theme}if(l.vars){for(var k in l.vars)r.style.setProperty(k,l.vars[k])}}catch(e){}})();`;

export default function BookingPage() {
  const [step, setStep] = useState<Step>("barber");
  const [services, setServices] = useState<Service[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [slots, setSlots] = useState<string[]>([]);
  // Cupos que quedan por hora (solo negocios de Kinesiologia con mas de 1 cliente por bloque).
  const [spots, setSpots] = useState<Record<string, number>>({});
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Selections
  const [selectedServices, setSelectedServices] = useState<Service[]>([]);
  const [selectedBarber, setSelectedBarber] = useState<Barber | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [clientName, setClientName] = useState("");
  const [heardFrom, setHeardFrom] = useState(""); // "¿Cómo nos conociste?" (opcional)
  // Solo se pregunta a personas realmente nuevas (sin ficha con su celular ni correo en este negocio).
  const [preguntarOrigen, setPreguntarOrigen] = useState(false);
  const [clientEmail, setClientEmail] = useState("");
  const [clientCode, setClientCode] = useState("");
  const [codeMsg, setCodeMsg] = useState<"" | "ok" | "no">("");
  const [marketingConsent, setMarketingConsent] = useState(true); // casilla marcada por defecto (decisión de Nico, 6 dic 2026); la persona la desmarca si no quiere
  const [clientPhone, setClientPhone] = useState("");

  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [clientFound, setClientFound] = useState(false);
  const [appointmentId, setAppointmentId] = useState("");
  const [promoFinal, setPromoFinal] = useState<{ code: string; discount: number } | null>(null); // cupón con el que quedó la reserva
  const [checkinCode, setCheckinCode] = useState<string | null>(null);
  // Pago del abono: el horario queda reservado 5 minutos mientras se paga (contador). Si no se paga a tiempo, se libera y no se toma la hora.
  const [pago, setPago] = useState<null | { ref: string | null; url: string; expira: number; monto: number; estado: "esperando" | "vencido" | "conflicto" }>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [slotsKey, setSlotsKey] = useState(0);
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [waitlistSubmitted, setWaitlistSubmitted] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [businessSuspended, setBusinessSuspended] = useState(false);
  const [businessLogoUrl, setBusinessLogoUrl] = useState<string | null>(null);
  const [businessInfo, setBusinessInfo] = useState<BusinessInfo | null>(null);
  // Vista de reserva: "time" (día y hora primero) o "professional" (profesional primero).
  const [viewMode, setViewMode] = useState<"time" | "professional">("professional");
  // ?vista=ambas (tótem del local y su QR): siempre parte por horario, con el PRIMER PROFESIONAL DISPONIBLE, y deja elegir un profesional
  // con el botón de arriba; se aplica aunque el negocio tenga otra vista por defecto.
  // En la pantalla del tótem (?kiosko=1) se ofrecen también las horas que empezaron hace menos de 15 min (llegó un poco tarde).
  const kioskoQ = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("kiosko") === "1" ? "&kiosko=1" : "";
  const vistaAmbas = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("vista") === "ambas";
  // true = el cliente llego directo a un profesional (link personal o negocio con uno solo).
  const [directEntry, setDirectEntry] = useState(false);
  const [expandedService, setExpandedService] = useState<string | null>(null);
  // «Volver al sistema» solo se muestra si hay una sesion abierta (el personal del negocio); un cliente no lo necesita. No cierra la sesión.
  const [hasSession, setHasSession] = useState(false);
  useEffect(() => {
    import("@/lib/supabase/client").then(({ createClient }) => createClient().auth.getUser())
      .then(({ data }) => setHasSession(!!data?.user)).catch(() => {});
  }, []);
  useEffect(() => { captureAdParams(); }, []);
  // Medición de visitas de campaña (migración 206): vista, pasos, clics y tiempo. Solo si la visita trae utm_* o fbclid.
  useEffect(() => { const id = (businessInfo as any)?.id; if (id) iniciarMedicion(id, readAdParams(), varianteEntrada()); }, [(businessInfo as any)?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = (businessInfo as any)?.id;
    const tel = clientPhone.replace(/\D/g, "");
    const correoOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clientEmail.trim());
    if (!id || (tel.length < 8 && !correoOk)) { setPreguntarOrigen(false); return; }
    const t = setTimeout(() => {
      fetch(`/api/public/cliente-nuevo?tenantId=${encodeURIComponent(id)}&phone=${encodeURIComponent(clientPhone)}&email=${encodeURIComponent(clientEmail.trim())}`)
        .then((r) => r.json()).then((d) => setPreguntarOrigen(d?.preguntar !== false)).catch(() => setPreguntarOrigen(true));
    }, 600);
    return () => clearTimeout(t);
  }, [clientPhone, clientEmail, (businessInfo as any)?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { pasoReserva(step); }, [step, (businessInfo as any)?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Decoración de fondo elegida por el super admin; si no se puede leer, queda el diseño clásico.
  const [disenoGuardado, setDisenoGuardado] = useState<DisenoPorPantalla | null>(null);
  const [esPc, setEsPc] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 768px)");
    const ver = () => setEsPc(q.matches);
    ver(); q.addEventListener("change", ver);
    return () => q.removeEventListener("change", ver);
  }, []);
  // Vista previa del super admin (?vista_diseno=1 dentro de su pantalla): muestra el borrador que le envía, sin publicar nada.
  const enVistaPrevia = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("vista_diseno") === "1";
  const [borradorDiseno, setBorradorDiseno] = useState<DisenoAgenda | null>(null);
  useEffect(() => {
    if (!enVistaPrevia) return;
    const recibir = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "rb-diseno") setBorradorDiseno(normalizarDiseno(e.data.diseno)); };
    window.addEventListener("message", recibir);
    window.parent?.postMessage({ type: "rb-diseno-listo" }, window.location.origin);
    return () => window.removeEventListener("message", recibir);
  }, [enVistaPrevia]);
  const disenoAgenda = borradorDiseno || disenoGuardado?.[esPc ? "pc" : "movil"] || null;
  // Si el negocio activó "usar los colores del sistema", la página de reservas usa su tema (migración 151).
  // vista_tema: el administrador abre su página con un tema para verla antes de activarlo (solo cambia la vista).
  const vistaTema = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("vista_tema") : null;
  // El diseño de agenda del super admin manda sobre el aspecto del negocio solo si eligió un fondo o un color.
  useEffect(() => {
    const id = (businessInfo as any)?.id;
    if (!id && /[?&](tenant|branch)=/.test(window.location.search)) return; // se espera el negocio para pedir su diseño propio
    fetch(`/api/public/agenda-design${id ? `?tenant=${id}` : ""}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => setDisenoGuardado(normalizarPorPantalla(d)));
  }, [(businessInfo as any)?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const colorTheme = isAppTheme(vistaTema) ? vistaTema : disenoAgenda?.fondo || (businessInfo as any)?.color_theme;
  useEffect(() => {
    if (!isAppTheme(colorTheme)) return;
    applyColorTheme(document.documentElement, colorTheme);
    return () => clearColorTheme(document.documentElement);
  }, [colorTheme]);
  // Color principal del negocio (migración 178). vista_color: el administrador lo prueba antes de guardar (solo cambia la vista).
  const vistaColor = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("vista_color") : null;
  const acento = esHexAcento(vistaColor ? `#${vistaColor}` : null) ? `#${vistaColor}` : disenoAgenda?.tarjetas.colores.principal || (disenoAgenda?.tema === "ano_nuevo" ? "#E8C872" : (businessInfo as any)?.accent_color); // Año Nuevo: dorado, como el tótem
  useEffect(() => {
    if (!esHexAcento(acento)) return;
    const vars = variablesDeAcento(acento, isDarkTheme(colorTheme));
    if (!vars) return;
    const root = document.documentElement;
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    return () => { for (const k of Object.keys(vars)) root.style.removeProperty(k); };
  }, [acento, colorTheme]);
  // Recuerda el aspecto de este negocio para la próxima visita (se aplica antes de pintar). Solo con los datos ya cargados.
  useEffect(() => {
    if (!businessInfo || enVistaPrevia) return;
    try {
      const slug = slugDeLaRuta();
      if (!slug) return;
      const vars = esHexAcento(acento) ? variablesDeAcento(acento, isDarkTheme(colorTheme)) : null;
      if (!isAppTheme(colorTheme) && !vars) {
        // El negocio ya no tiene aspecto propio: se limpia lo que pudo aplicar el recuerdo anterior.
        localStorage.removeItem(LOOK_PREFIX + slug);
        clearColorTheme(document.documentElement);
        for (const k of ["--brand-blue", "--brand-accent", "--primary", "--ring"]) document.documentElement.style.removeProperty(k);
        return;
      }
      localStorage.setItem(LOOK_PREFIX + slug, JSON.stringify({ theme: isAppTheme(colorTheme) ? colorTheme : null, dark: isDarkTheme(colorTheme), vars }));
    } catch { /* sin almacenamiento: solo se pierde el recuerdo */ }
  }, [businessInfo, colorTheme, acento]);
  const carruselPros = useRef<HTMLDivElement>(null);
  const preselectSlot = useRef<string>(""); // hora elegida en la vista por horario
  const [depositRequired, setDepositRequired] = useState(false);
  const [depositPercentage, setDepositPercentage] = useState(30);
  const [depositMode, setDepositMode] = useState<"percent" | "fixed">("percent");
  const [depositFixed, setDepositFixed] = useState<number | null>(null);
  const [depositMessage, setDepositMessage] = useState("");
  const [depositPolicy, setDepositPolicy] = useState("");

  // Computed totals
  const totalPrice = selectedServices.reduce((sum, s) => sum + Number(s.price), 0);
  // Código promocional (también llega en el link: ?cupon=CODIGO, como el del correo de la promoción).
  const [codigoPromo, setCodigoPromo] = useState("");
  const [promoEstado, setPromoEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [promoDescuento, setPromoDescuento] = useState(0);
  useEffect(() => { const c = new URLSearchParams(window.location.search).get("cupon"); if (c) setCodigoPromo(c.toUpperCase().slice(0, 40)); }, []);
  useEffect(() => { setPromoEstado(null); setPromoDescuento(0); }, [codigoPromo, selectedSlot, selectedBarber?.id, totalPrice]);
  const revisarPromo = async () => {
    if (!codigoPromo.trim() || !selectedBarber || !selectedSlot) return;
    const d = await fetch("/api/public/coupon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: codigoPromo, barberId: selectedBarber.id, startTime: selectedSlot, total: totalPrice, serviceIds: selectedServices.map((s) => s.id) }) }).then((r) => r.json()).catch(() => null);
    if (!d) setPromoEstado({ ok: false, texto: "No pudimos revisar el código. Intenta de nuevo." });
    else if (!d.valid) setPromoEstado({ ok: false, texto: d.message });
    else { setPromoDescuento(d.discount || 0); setPromoEstado({ ok: true, texto: d.discount > 0 ? `Código aplicado: pagas ${formatCurrency(totalPrice - d.discount)} en el local (antes ${formatCurrency(totalPrice)}).` : `Código aplicado${d.description ? `: ${d.description}` : ""}.` }); }
  };
  const totalDuration = Math.max(5, selectedServices.reduce((sum, s) => sum + s.duration, 0));
  const duracionVisible = Math.max(5, selectedServices.reduce((sum, s) => sum + (s.publicDuration ?? s.duration), 0));
  useEffect(() => { if (depositRequired && codigoPromo && selectedSlot) revisarPromo(); }, [depositRequired, selectedSlot, selectedBarber?.id, totalPrice]); // eslint-disable-line react-hooks/exhaustive-deps

  const [closedDays, setClosedDays] = useState<number[]>([]);
  // Fechas puntuales en que el profesional esta de vacaciones.
  const [closedDates, setClosedDates] = useState<string[]>([]);
  const [openDates, setOpenDates] = useState<string[]>([]); // dias extra: abiertos aunque ese dia de la semana este cerrado
  // true cuando el cliente uso "Primer profesional disponible" (la cita se marca como asignada sola).
  const [autoAssigned, setAutoAssigned] = useState(false);
  const [closedDaysLoaded, setClosedDaysLoaded] = useState(false);
  const [tenantSlugState, setTenantSlugState] = useState<string>("");
  const [aspectoListo, setAspectoListo] = useState(false);
  useEffect(() => {
    try { if (!slugDeLaRuta() || localStorage.getItem(LOOK_PREFIX + slugDeLaRuta())) { setAspectoListo(true); return; } } catch { setAspectoListo(true); return; }
    const id = setTimeout(() => setAspectoListo(true), 1800); // tope: si los datos tardan, se muestra igual
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    // Get tenant slug from URL params
    const urlParams = new URLSearchParams(window.location.search);
    // Link corto /<negocio>/<profesional>: negocio y profesional vienen de la ruta.
    const pathParts = window.location.pathname.split("/").filter(Boolean);
    // /<negocio> (1 parte) o /<negocio>/<profesional> (2 partes); /booking?tenant=… sigue funcionando.
    const pathTenant = (pathParts.length === 1 || pathParts.length === 2) && pathParts[0] !== "booking" ? decodeURIComponent(pathParts[0]) : null;
    // «/<negocio>/whatsapp» no es un profesional (muestra el equipo); «/<profesional>-whatsapp» es ese profesional.
    const pathProfRaw = pathTenant && pathParts.length === 2 ? decodeURIComponent(pathParts[1]) : null;
    const pathProf = pathProfRaw === "whatsapp" ? null : pathProfRaw;
    const tenantSlug = urlParams.get("tenant") || urlParams.get("branch") || pathTenant;
    if (tenantSlug) setTenantSlugState(tenantSlug);
    const barberSlug = urlParams.get("profesional") || urlParams.get("barber");
    const profSlugParam = urlParams.get("prof") || pathProf; // preferred: unique readable booking_slug
    const barberIdParam = urlParams.get("barberId"); // also unambiguous (uuid)
    const barberUrl = tenantSlug ? `/api/public/barbers?branch=${tenantSlug}` : "/api/public/barbers";

    // Fetch business info if on subdomain
    if (tenantSlug) {
      fetch(`/api/public/business-info?slug=${tenantSlug}`).then((r) => r.json()).then((data) => {
        // El negocio cambió su link: se pasa al nuevo, conservando el profesional y los parámetros (utm, etc.).
        if (data.movedTo) {
          const partes = window.location.pathname.split("/").filter(Boolean);
          const usaRuta = partes.length >= 1 && partes[0] !== "booking";
          if (usaRuta) { partes[0] = data.movedTo; window.location.replace(`/${partes.join("/")}${window.location.search}`); }
          else { const q = new URLSearchParams(window.location.search); q.set("tenant", data.movedTo); window.location.replace(`${window.location.pathname}?${q.toString()}`); }
          return;
        }
        setAspectoListo(true);
        if (data.name) {
          setBusinessName(data.name); setBusinessInfo(data);
          if (data.suspended) setBusinessSuspended(true);
          if (data.booking_view_mode === "time" || new URLSearchParams(window.location.search).get("vista") === "ambas") setViewMode("time");
        }
        if (data.logo_url) setBusinessLogoUrl(data.logo_url);
        // Fetch deposit settings for this tenant
        if (data.id) {
          fetch(`/api/settings/deposit?tenantId=${data.id}`).then((r) => r.json()).then((dep) => {
            // Solo se exige el abono si el negocio lo activó Y tiene su cuenta de Mercado Pago conectada.
            if (dep.deposit_enabled && dep.deposit_ready !== false) {
              setDepositRequired(true);
              setDepositPercentage(dep.deposit_percentage || 30);
              setDepositMode(dep.deposit_mode === "fixed" ? "fixed" : "percent");
              setDepositFixed(dep.deposit_fixed_amount ?? null);
              setDepositMessage(dep.deposit_message || "");
              setDepositPolicy(textoPoliticaAbono(dep.deposit_refund_policy, dep.deposit_refund_hours));
            }
          }).catch(() => {});
        }
      }).catch(() => {});
    }

    const nameToSlug = (n: string) =>
      (n || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    // Personal link path: if we have a specific barber (by id), resolve that barber
    // DIRECTLY — don't depend on the tenant-filtered list matching. This is what makes
    // the professional's own link reliably open THEIR services instead of falling back
    // to "selecciona un profesional" or the wrong person.
    if (barberIdParam) {
      fetch(`/api/public/barber?id=${barberIdParam}`).then((r) => r.json()).then((res) => {
        if (res?.barber) {
          setSelectedBarber(res.barber);
          setDirectEntry(true);
          setStep("service");
          if (res.tenant?.logo_url) setBusinessLogoUrl(res.tenant.logo_url);
          if (res.tenant?.name) setBusinessName(res.tenant.name);
        }
      }).catch(() => {});
    }

    fetch(barberUrl).then((r) => r.json()).then((data) => {
      setBarbers(data);
      // If the link didn't carry a barberId, auto-select from the list by:
      //   1. ?prof=<booking_slug or name-slug>
      //   2. ?profesional=<name> (legacy)
      if (!barberIdParam && data.length > 0) {
        let match: any = null;
        if (profSlugParam) {
          const sinWa = profSlugParam.replace(/-whatsapp$/, "");
          match = data.find((b: any) => b.booking_slug === profSlugParam) ||
                  data.find((b: any) => nameToSlug(b.name) === profSlugParam) ||
                  data.find((b: any) => b.booking_slug === sinWa) ||
                  data.find((b: any) => nameToSlug(b.name) === sinWa);
        }
        if (!match && barberSlug) {
          match = data.find((b: any) => nameToSlug(b.name) === barberSlug);
        }
        // Negocio con un solo profesional: no hay nada que elegir, se salta ese paso.
        if (!match && !profSlugParam && !barberSlug && data.length === 1) match = data[0];
        if (match) {
          setSelectedBarber(match);
          setDirectEntry(true);
          setStep("service");
        }
      }
    });
  }, []);

  // Closed days come from the SELECTED professional's schedule (their own days, falling
  // back to their business's hours) — not a global business-hours list. That list had no
  // tenant for anonymous clients and hid Sunday for everyone, so a professional who only
  // works Sundays never showed that day.
  useEffect(() => {
    if (!selectedBarber) return;
    setClosedDaysLoaded(false);
    fetch(`/api/public/barber-days?barberId=${selectedBarber.id}`)
      .then((r) => r.json())
      .then((data) => { setClosedDays(Array.isArray(data?.closedDays) ? data.closedDays : []); setClosedDates(Array.isArray(data?.closedDates) ? data.closedDates : []); setOpenDates(Array.isArray(data?.openDates) ? data.openDates : []); })
      .catch(() => setClosedDays([]))
      .finally(() => setClosedDaysLoaded(true));
  }, [selectedBarber]);

  // Load services when barber is selected (with custom prices)
  useEffect(() => {
    if (selectedBarber) {
      fetch(`/api/public/barber-services?barberId=${selectedBarber.id}`)
        .then((r) => r.json())
        .then((data) => setServices(Array.isArray(data) ? data : []));
    }
  }, [selectedBarber]);

  // Default to TODAY (not tomorrow). If today happens to be a day the business is
  // closed, fall back to the next open day. Runs once closedDays has loaded so we
  // don't default into a closed day by mistake.
  useEffect(() => {
    if (!closedDaysLoaded) return; // wait for real data
    if (selectedDate) {
      // Keep the user's pick unless it falls on a day this professional doesn't attend.
      const [y, m, dd] = selectedDate.split("-").map(Number);
      if ((!closedDays.includes(new Date(y, m - 1, dd).getDay()) || openDates.includes(selectedDate)) && !closedDates.includes(selectedDate)) return;
    }
    let d = new Date();
    for (let i = 0; i < (businessInfo?.booking_window_days ?? 60); i++) {
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if ((!closedDays.includes(d.getDay()) || openDates.includes(ds)) && !closedDates.includes(ds)) {
        // Local date string, not UTC (toISOString shifted "today" to tomorrow in the
        // evening in Chile, which is exactly the "no aparece el dia actual" report).
        setSelectedDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
        return;
      }
      d.setDate(d.getDate() + 1);
    }
  }, [closedDaysLoaded, closedDays, closedDates, openDates]);

  // Fetch slots when barber or date changes
  useEffect(() => {
    if (selectedBarber && selectedDate && selectedServices.length > 0) {
      // Si el cliente cambia de dia (o de profesional) mientras carga, la respuesta vieja se descarta y no se muestran horas de otro dia:
      // antes podia elegir una hora de ayer bajo la fecha de hoy y la reserva se guardaba mezclada (doble reserva).
      let vigente = true;
      setLoadingSlots(true);
      setSlots([]); setSpots({});
      setSelectedSlot(preselectSlot.current);
      fetch(
        `/api/public/availability?barberId=${selectedBarber.id}&date=${selectedDate}&duration=${totalDuration}${kioskoQ}`
      )
        .then((r) => r.json())
        .then((data) => { if (vigente) { setSlots(data.slots || []); setSpots(data.spots || {}); } })
        .finally(() => { if (vigente) { setLoadingSlots(false); preselectSlot.current = ""; } });
      return () => { vigente = false; };
    }
  }, [selectedBarber, selectedDate, selectedServices, slotsKey]);

  // Con cupos por bloque otras personas pueden tomar un cupo mientras miras la lista: se refresca
  // sola cada 15 s (solo cuando el negocio usa cupos) y si tu hora se llena, se te avisa.
  const hasSpots = Object.keys(spots).length > 0;
  useEffect(() => {
    if (!hasSpots || step !== "datetime" || !selectedBarber || !selectedDate || selectedServices.length === 0) return;
    const id = setInterval(() => {
      fetch(`/api/public/availability?barberId=${selectedBarber.id}&date=${selectedDate}&duration=${totalDuration}${kioskoQ}`)
        .then((r) => r.json())
        .then((data) => {
          const fresh: string[] = data.slots || [];
          setSlots(fresh);
          setSpots(data.spots || {});
          setSelectedSlot((cur) => {
            if (cur && !fresh.includes(cur)) { setError("Esa hora se acaba de llenar. Elige otra."); return ""; }
            return cur;
          });
        })
        .catch(() => {});
    }, 15000);
    return () => clearInterval(id);
  }, [hasSpots, step, selectedBarber, selectedDate, selectedServices, totalDuration]);

  // Contador del pago: se actualiza cada segundo y se pregunta cada 3 s si ya se pagó (la cita se crea cuando Mercado Pago avisa).
  useEffect(() => {
    if (!pago) return;
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, [pago?.ref, pago?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pago || !pago.ref || pago.estado === "conflicto") return;
    const ref = pago.ref, limite = pago.expira + 60_000; // se sigue mirando un minuto despues por si pagó justo al final
    const sondeo = setInterval(async () => {
      if (Date.now() > limite) { clearInterval(sondeo); return; }
      try {
        const r = await fetch(`/api/booking/deposit-status?ref=${ref}`, { cache: "no-store" });
        const d = await r.json();
        if (d.estado === "pagado") { clearInterval(sondeo); setAppointmentId(d.appointmentId || ""); setPago(null); setStep("confirmed"); }
        else if (d.estado === "conflicto") { clearInterval(sondeo); setPago((p) => (p ? { ...p, estado: "conflicto" } : p)); }
      } catch { /* se reintenta en 3 s */ }
    }, 3000);
    return () => clearInterval(sondeo);
  }, [pago?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const segundosRestantes = pago ? Math.max(0, Math.ceil((pago.expira - ahora) / 1000)) : 0;
  const tiempoAgotado = !!pago && pago.estado === "esperando" && segundosRestantes === 0;
  const volverAElegirHora = () => {
    if (pago?.ref) fetch("/api/booking/deposit-release", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: pago.ref }) }).catch(() => {}); // libera el horario al tiro
    setPago(null); setSelectedSlot(""); setSlotsKey((k) => k + 1); setStep("datetime"); };
  const irAPagar = () => {
    if (!pago) return;
    const w = window.open(pago.url, "_blank", "noopener");
    if (!w) window.location.href = pago.url; // si el navegador bloquea la ventana nueva, se abre aquí
  };

  const handleBook = async () => {
    setError("");
    // La hora elegida debe ser del dia elegido; si no, se vuelve a pedir (nunca se reserva una mezcla).
    if (selectedSlot && selectedSlot.slice(0, 10) !== selectedDate) { setSelectedSlot(""); setSlotsKey((k) => k + 1); setError("Elige de nuevo la hora para ese día."); return; }
    setSubmitting(true);

    // If deposit is required, create MP checkout preference and redirect
    if (depositRequired) {
      const depositRes = await fetch("/api/booking/create-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceIds: selectedServices.map((s) => s.id),
          barberId: selectedBarber!.id,
          date: selectedDate,
          startTime: selectedSlot,
          clientName,
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone || null,
          notes: notes || null,
          totalPrice,
          marketingConsent,
          couponCode: codigoPromo.trim() || null,
        }),
      });

      const depositData = await depositRes.json();
      setSubmitting(false);

      if (depositData.checkoutUrl) {
        // El horario ya quedó reservado (5 minutos): se muestra el contador y el cliente paga en Mercado Pago sin perder esta pantalla.
        const seg = Number(depositData.segundos) || 210;
        setAhora(Date.now());
        setPago({ ref: depositData.intentRef || null, url: depositData.checkoutUrl, expira: Date.now() + seg * 1000, monto: Number(depositData.depositAmount) || 0, estado: "esperando" });
        return;
      } else {
        if (depositRes.status === 409) { setError(depositData.error || "Ese horario ya no está disponible. Elige otro."); setSlotsKey((k) => k + 1); return; }
        setError(depositData.error || "Error al crear link de pago");
        return;
      }
    }

    // Normal flow (no deposit required)
    const res = await fetch("/api/public/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serviceIds: selectedServices.map((s) => s.id),
        barberId: selectedBarber!.id,
        date: selectedDate,
        startTime: selectedSlot,
        clientName,
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone || null,
        notes: notes || null,
        autoAssigned,
        marketingConsent,
        adAttribution: readAdParams(),
        heardFrom: preguntarOrigen && heardFrom ? heardFrom : undefined,
        couponCode: codigoPromo.trim() || null,
      }),
    });

    const data = await res.json();
    setSubmitting(false);

    if (res.ok) {
      setAppointmentId(data.appointmentId || "");
      setPromoFinal(data.promo || null);
      setStep("confirmed");
    } else {
      setError(data.error || "Error al agendar. Intenta de nuevo.");
    }
  };

  // Código corto de llegada (para el tótem del local): se muestra en «Cita confirmada» y también va en el correo.
  useEffect(() => {
    if (step !== "confirmed" || !appointmentId) return;
    let vivo = true;
    fetch(`/api/public/checkin-code?id=${encodeURIComponent(appointmentId)}`).then((r) => r.json()).then((d) => { if (vivo) setCheckinCode(d?.code || null); }).catch(() => {});
    return () => { vivo = false; };
  }, [step, appointmentId]);

  // Generate date options (next 14 days, excluding past)
  // Use a LOCAL date string (not toISOString, which is UTC): in Chile that shifted the
  // day forward in the evening, so "today" disappeared from the picker and the first
  // selectable day looked like tomorrow. Format the date in local time instead.
  const toLocalDateStr = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dateOptions: string[] = [];
  for (let i = 0; i < (businessInfo?.booking_window_days ?? 14); i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    // Skip closed days (y las fechas de vacaciones del profesional)
    if (closedDays.includes(d.getDay()) && !openDates.includes(toLocalDateStr(d))) continue;
    if (closedDates.includes(toLocalDateStr(d))) continue;
    dateOptions.push(toLocalDateStr(d));
  }

  // Vista por horario disponible solo si el negocio la eligió y hay link de negocio.
  const viewPref = vistaAmbas ? "both" : (businessInfo?.booking_view_mode || "professional");
  const timeViewAllowed = !!tenantSlugState && (viewPref === "time" || viewPref === "both");
  const professionalViewAllowed = viewPref !== "time" || enVistaPrevia;
  const activeView: "time" | "professional" =
    enVistaPrevia ? "professional" : timeViewAllowed && !professionalViewAllowed ? "time" : !timeViewAllowed ? "professional" : viewMode;
  const closedWeekdays = (businessInfo?.hours || []).filter((h) => h.is_closed).map((h) => h.day_of_week);

  const elegirPrimero = async () => {
    // Sin fecha elegida no se manda "hoy": el servidor busca quien tenga horas libres en los proximos dias.
    const faParams = new URLSearchParams();
    if (selectedDate) faParams.set("date", selectedDate);
    if (tenantSlugState) faParams.set("tenant", tenantSlugState);
    if (kioskoQ) faParams.set("kiosko", "1");
    const res = await fetch(`/api/public/first-available?${faParams.toString()}`);
    const data = await res.json();
    if (data.barber) {
      setError("");
      setAutoAssigned(true);
      setSelectedBarber(data.barber);
      setSelectedServices([]);
      setStep("service");
    } else {
      // Nadie con horas libres ese dia (agenda cerrada, bloqueos o completa): se avisa en vez de no hacer nada.
      setError("No hay profesionales con horas libres ese día. Elige otra fecha u otro profesional.");
    }
  };

  const handleTimePick = (p: TimePick) => {
    preselectSlot.current = p.slot;
    setAutoAssigned(!!p.auto);
    setSelectedBarber({ id: p.barber.id, name: p.barber.name, avatar_url: p.barber.avatar_url, bio: null, specialties: null, intro_video_url: null, years_experience: null });
    setSelectedServices(p.services.map((sv) => ({ id: sv.id, name: sv.name, description: sv.description, price: sv.price, duration: sv.duration, publicDuration: (sv as any).publicDuration })));
    setSelectedDate(p.date);
    setSelectedSlot(p.slot);
    setStep("details");
  };

  // El perfil completo del negocio se muestra en el primer paso.
  // Con el link directo a un profesional el cliente salta a los servicios; si el negocio lo activo
  // (Preferencias de reservas), la presentacion se muestra igual arriba de los servicios.
  // Primera pantalla alternativa para anuncios (solo si el enlace la pide, ver lib/variante-entrada).
  const [variante, setVariante] = useState<Variante | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  useEffect(() => { setVariante(varianteEntrada()); }, []);
  const entradaRapida = variante === "rapida" && !verTodos && step === "barber" && !enVistaPrevia && !!businessInfo?.name && barbers.length > 1;
  const showProfile = !entradaRapida && !!businessInfo?.name && (step === "barber" || (step === "service" && directEntry && !!businessInfo.booking_show_profile_direct));

  // Medicion de anuncios del NEGOCIO (solo si conecto su Pixel y la persona acepto cookies): reserva confirmada = Schedule.
  // No se manda nombre del servicio ni del cliente. El id evita contarla doble si la pantalla se recarga.
  const pixelDelNegocio = businessInfo?.meta_pixel_id || null;
  useEffect(() => {
    if (step !== "confirmed" || !pixelDelNegocio) return;
    track("Schedule", undefined, eventId("schedule", appointmentId || undefined), pixelDelNegocio);
  }, [step, pixelDelNegocio]); // eslint-disable-line react-hooks/exhaustive-deps

  if (businessSuspended) {
    return (
      <div className="min-h-screen bg-brand-light flex items-center justify-center p-4">
        <div className="text-center">
          <h1 className="text-xl font-bold text-brand-dark">Reservas no disponibles</h1>
          <p className="text-sm text-brand-gray mt-2">{businessName ? `${businessName} no está` : "Este negocio no está"} recibiendo reservas por el momento.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen bg-brand-light text-brand-dark" style={{ opacity: aspectoListo ? 1 : 0, transition: "opacity .18s ease" }}>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_LOOK }} />
      {disenoAgenda && <style>{cssMedidas(disenoAgenda)}</style>}
      {!kioskoQ && disenoAgenda && <FormasFlotantes diseno={disenoAgenda} />}
      {pixelDelNegocio && !enVistaPrevia && <MetaPixel pixelId={pixelDelNegocio} business={businessName || "Este negocio"} viewContent="Reserva online" />}
      {pago && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 text-center shadow-2xl">
            {pago.estado === "conflicto" ? (
              <>
                <h2 className="text-lg font-bold text-brand-dark">Recibimos tu pago, pero la hora se ocupó</h2>
                <p className="text-sm text-brand-gray">Otra persona alcanzó a tomar ese horario. El negocio te devolverá el abono o te dará otra hora; te contactarán a tu correo.</p>
                <button type="button" onClick={volverAElegirHora} className="w-full rounded-xl bg-brand-blue py-3 font-bold text-white">Entendido</button>
              </>
            ) : tiempoAgotado ? (
              <>
                <h2 className="text-lg font-bold text-brand-dark">Se acabó el tiempo</h2>
                <p className="text-sm text-brand-gray">No alcanzaste a pagar, así que <b>liberamos tu horario</b> y no se tomó. Si ya pagaste, espera unos segundos: se confirma sola.</p>
                <button type="button" onClick={volverAElegirHora} className="w-full rounded-xl bg-brand-blue py-3 font-bold text-white">Elegir la hora de nuevo</button>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-brand-dark">Tu horario está reservado</h2>
                <p className="font-mono text-5xl font-extrabold tabular-nums text-brand-blue" aria-live="polite">{String(Math.floor(segundosRestantes / 60)).padStart(2, "0")}:{String(segundosRestantes % 60).padStart(2, "0")}</p>
                <p className="text-sm text-brand-gray">Tienes ese tiempo para pagar el abono de <b className="text-brand-dark">{formatCurrency(pago.monto)}</b>. Si no pagas, el horario se libera y no se toma.</p>
                <button type="button" onClick={irAPagar} className="w-full rounded-xl bg-brand-blue py-3 font-bold text-white">Pagar con Mercado Pago</button>
                <p className="text-[11px] text-brand-gray">Se abre en otra pestaña. Cuando el pago se apruebe, esta pantalla se confirma sola.</p>
                <button type="button" onClick={volverAElegirHora} className="text-xs text-brand-gray underline">Cancelar y elegir otra hora</button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Header: logo y nombre del negocio integrados (con la presentacion visible solo dice "Agendar hora") */}
      <div className="sticky top-0 z-30 border-b border-gray-100 bg-white/90 dark:border-white/10 dark:bg-brand-white px-4 py-2.5 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          {showProfile ? (
            <p className="flex-1 text-xs font-medium uppercase tracking-widest text-brand-blue">Agendar hora</p>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {businessLogoUrl ? (
                <img src={businessLogoUrl} alt={businessName || "Logo"} className="h-10 w-10 flex-shrink-0 rounded-xl border border-gray-100 object-cover shadow-sm" />
              ) : (
                <img src="/logo-horizontal.png" alt="re-booking" className="h-8 flex-shrink-0" />
              )}
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-bold text-brand-dark">{businessName || "Agendar hora"}</p>
                {businessName && <p className="text-[11px] text-brand-gray">Agenda tu hora online</p>}
              </div>
            </div>
          )}
          {hasSession && (
            // El personal que abre su página pública NO cierra sesión: vuelve al sistema, a donde estaba (la sesión sigue abierta).
            <button onClick={() => {
              try {
                const ref = document.referrer ? new URL(document.referrer) : null;
                if (ref && ref.origin === window.location.origin && ref.pathname.startsWith("/dashboard")) { window.location.href = ref.pathname + ref.search; return; }
              } catch { /* sin referrer */ }
              if (window.history.length > 1) { window.history.back(); return; }
              window.location.href = "/dashboard";
            }} className="rounded px-2 py-1 text-xs text-brand-gray transition-colors hover:text-brand-dark">
              Volver al sistema
            </button>
          )}
        </div>
      </div>

      <div className={`mx-auto px-4 py-4 sm:py-6 ${kioskoQ ? "max-w-2xl" : "max-w-2xl lg:max-w-4xl"}`}>

        {/* Perfil del negocio (banner, logo, estrellas, dirección, cómo llegar…) */}
        {/* Perfil del negocio (banner, logo, estrellas, dirección, cómo llegar…) */}
        {showProfile && businessInfo && <BusinessProfile info={businessInfo} />}
        <div className="min-w-0">

        {/* Botón pequeño para cambiar de vista (solo si el negocio eligió "ambas") */}
        {!entradaRapida && step === "barber" && timeViewAllowed && professionalViewAllowed && (
          <div className="rb-d-selector mb-3 flex justify-center">
            <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 text-xs font-semibold shadow-sm">
              <button onClick={() => setViewMode("time")} className={`rounded-full px-4 py-1.5 transition ${activeView === "time" ? "bg-brand-blue text-white" : "text-brand-gray"}`}>{vistaAmbas ? "Primer profesional disponible" : "Por horario"}</button>
              <button onClick={() => setViewMode("professional")} className={`rounded-full px-4 py-1.5 transition ${activeView === "professional" ? "bg-brand-blue text-white" : "text-brand-gray"}`}>{vistaAmbas ? "Elegir profesional" : "Por profesional"}</button>
            </div>
          </div>
        )}

        {/* Progress indicator */}
        {step !== "confirmed" && (
          <div className="rb-d-pasos flex items-center justify-center gap-1.5 mb-4">
            {["barber", "service", "datetime", "details"].map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                  step === s ? "bg-brand-blue text-white" :
                  ["barber", "service", "datetime", "details"].indexOf(step) > i
                    ? "bg-green-500 text-white"
                    : "bg-gray-100 text-brand-gray"
                }`}>
                  {i + 1}
                </div>
                {i < 3 && <div className="w-8 h-0.5 bg-gray-200" />}
              </div>
            ))}
          </div>
        )}

        {/* Step 2: Service (después de elegir barbero) */}
        {step === "service" && (
          // pb-28 leaves room so the sticky "Continuar" bar never covers the last service.
          <div className="pb-28">
            {barbers.length !== 1 && (
              <button onClick={() => setStep("barber")} className="text-brand-gray hover:text-brand-blue text-sm mb-4 flex items-center gap-1">
                ← Volver
              </button>
            )}
            <h2 className="text-lg font-bold mb-1">Servicios de {selectedBarber?.name}</h2>
            <p className="text-sm text-brand-gray mb-3">Selecciona uno o mas servicios</p>
            <div className="space-y-2.5">
              {services.map((s) => {
                const isSelected = selectedServices.some((ss) => ss.id === s.id);
                const longDesc = (s.description || "").length > 90;
                const expanded = expandedService === s.id;
                const toggle = () => setSelectedServices(isSelected ? selectedServices.filter((ss) => ss.id !== s.id) : [...selectedServices, s]);
                return (
                  <div
                    key={s.id}
                    role="button"
                    tabIndex={0}
                    onClick={toggle}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}
                    className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? "border-brand-blue bg-brand-blue/10"
                        : "border-gray-200 bg-white hover:border-brand-blue hover:bg-blue-50/50"
                    }`}
                  >
                    <div className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border-2 ${
                      isSelected ? "border-brand-blue bg-brand-blue" : "border-gray-300"
                    }`}>
                      {isSelected && <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                    </div>
                    {/* Foto de referencia del servicio */}
                    {s.imageUrl && (
                      <img src={s.imageUrl} alt={s.name} className="h-14 w-14 flex-shrink-0 rounded-lg object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-snug text-brand-dark">{s.name}</p>
                        <p className="flex-shrink-0 text-sm font-bold text-brand-blue">{formatCurrency(Number(s.price))}</p>
                      </div>
                      <p className="mt-0.5 text-xs text-brand-gray">{s.publicDuration ?? s.duration} min</p>
                      {s.description && (
                        <p className={`mt-1 whitespace-pre-line text-xs leading-relaxed text-brand-gray ${expanded ? "" : "line-clamp-2"}`}>{s.description}</p>
                      )}
                      {longDesc && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => { e.stopPropagation(); setExpandedService(expanded ? null : s.id); }}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); setExpandedService(expanded ? null : s.id); } }}
                          className="mt-1 inline-block text-xs font-semibold text-brand-blue underline"
                        >
                          {expanded ? "Ver menos" : "Ver más"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* Sticky bottom bar for the service step: the "Continuar" button stays pinned to
            the bottom of the screen the moment a service is picked, so the client doesn't
            have to scroll past the whole list to find it. Shows the running total too. */}
        {step === "service" && selectedServices.length > 0 && (
          <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
            <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-brand-gray leading-tight">
                  {selectedServices.length} servicio{selectedServices.length > 1 ? "s" : ""} · {duracionVisible} min
                </p>
                <p className="text-brand-blue font-bold text-lg leading-tight">{formatCurrency(totalPrice)}</p>
              </div>
              <button
                onClick={() => setStep("datetime")}
                className="shrink-0 px-8 py-3 rounded-xl bg-brand-blue text-white font-bold hover:bg-blue-700 transition-colors"
              >
                Continuar
              </button>
            </div>
          </div>
        )}

        {/* Vista por horario: servicio → día y hora → profesional disponible */}
        {entradaRapida && businessInfo && (
          <EntradaRapida tenantId={businessInfo.id || ""} tenantSlug={tenantSlugState} nombre={businessInfo.name || ""} barbers={barbers}
            onPrimero={elegirPrimero} onElegir={() => { setError(""); setVerTodos(true); }} error={error} />
        )}

        {!entradaRapida && step === "barber" && activeView === "time" && (
          <TimeFirstFlow tenantSlug={tenantSlugState} closedWeekdays={closedWeekdays} windowDays={businessInfo?.booking_window_days ?? null} onPick={handleTimePick} agruparPorCategoria={vistaAmbas} kiosko={!!kioskoQ} />
        )}

        {/* Step 1: Barber (PRIMERO) */}
        {!entradaRapida && step === "barber" && activeView === "professional" && (
          <div>
            <h2 className="rb-d-titulo text-lg font-bold mb-2">Elige tu profesional</h2>

            {/* «Primer profesional disponible» solo tiene sentido si hay más de uno que elegir */}
            {barbers.length > 1 && (
            <button
              onClick={elegirPrimero}
              className="rb-d-primero w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-brand-blue bg-brand-blue/10 hover:bg-brand-blue/20 transition-colors text-center"
            >
              <p className="font-bold text-brand-blue text-sm">Primer profesional disponible</p>
              <p className="text-[11px] text-brand-gray">Te asignamos al que tenga más disponibilidad</p>
            </button>
            )}

            {error && <p className="mb-4 text-sm text-red-500 text-center bg-red-50 rounded-lg py-2">{error}</p>}
            {barbers.length > 1 && <p className="text-center text-[11px] text-brand-gray mb-2">o elige directamente:</p>}

            <div className="relative">
              <TarjetasProfesionales barbers={barbers} config={disenoAgenda?.tarjetas} carrusel={carruselPros}
                onElegir={(b) => { setError(""); setAutoAssigned(false); setSelectedBarber(b); setSelectedServices([]); setStep("service"); }} />
              {barbers.length > 4 && (
                <>
                  <button type="button" aria-label="Anteriores" onClick={() => carruselPros.current?.scrollBy({ left: -430, behavior: "smooth" })} className="absolute -left-3 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-brand-dark shadow md:flex">‹</button>
                  <button type="button" aria-label="Siguientes" onClick={() => carruselPros.current?.scrollBy({ left: 430, behavior: "smooth" })} className="absolute -right-3 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-brand-dark shadow md:flex">›</button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Date & Time */}
        {step === "datetime" && (
          <div>
            <button onClick={() => setStep("service")} className="text-brand-gray hover:text-brand-blue text-sm mb-4 flex items-center gap-1">
              ← Volver
            </button>
            <h2 className="text-lg font-bold mb-1">Selecciona fecha y hora</h2>
            <p className="text-sm text-brand-gray mb-3">{selectedServices.map((s) => s.name).join(" + ")} con {selectedBarber?.name}</p>

            {/* Date selection */}
            <div className="mb-3">
              <label className="text-xs text-brand-gray mb-1 block">Fecha</label>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {dateOptions.map((d) => {
                  const dateObj = new Date(d + "T12:00:00");
                  const dayName = dateObj.toLocaleDateString("es-CL", { weekday: "short" });
                  const dayNum = dateObj.getDate();
                  const monthName = dateObj.toLocaleDateString("es-CL", { month: "short" });
                  return (
                    <button
                      key={d}
                      onClick={() => setSelectedDate(d)}
                      className={`flex-shrink-0 flex flex-col items-center px-2.5 py-1.5 rounded-xl border transition-colors ${
                        selectedDate === d
                          ? "border-brand-blue bg-brand-blue/10 text-brand-dark"
                          : "border-gray-200 text-brand-gray hover:border-brand-blue/50"
                      }`}
                    >
                      <span className="text-xs uppercase">{dayName}</span>
                      <span className="text-base font-bold leading-tight">{dayNum}</span>
                      <span className="text-xs">{monthName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time slots */}
            <div>
              <label className="text-xs text-brand-gray mb-1 block">Hora disponible</label>
              {loadingSlots ? (
                <div className="text-center py-8 text-brand-gray">Buscando horarios...</div>
              ) : slots.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-brand-gray mb-4">No hay horarios disponibles para esta fecha</p>
                  {!showWaitlist && !waitlistSubmitted && (
                    <button
                      onClick={() => setShowWaitlist(true)}
                      className="px-4 py-2 border border-brand-blue text-brand-blue rounded-xl hover:bg-brand-blue/10 text-sm"
                    >
                      Avisame cuando haya hora
                    </button>
                  )}
                  {showWaitlist && (
                    <div className="mt-4 p-4 bg-white border border-gray-200 rounded-xl text-left space-y-3">
                      <p className="text-sm text-brand-dark font-medium">Te avisamos cuando se libere una hora:</p>
                      <input
                        type="text"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-3 py-2 text-sm text-brand-dark placeholder:text-brand-gray focus:ring-2 focus:ring-brand-blue focus:border-transparent outline-none"
                      />
                      <input
                        type="email"
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        placeholder="Email"
                        className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-3 py-2 text-sm text-brand-dark placeholder:text-brand-gray focus:ring-2 focus:ring-brand-blue focus:border-transparent outline-none"
                      />
                      <input
                        type="tel"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="Telefono (WhatsApp)"
                        className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-3 py-2 text-sm text-brand-dark placeholder:text-brand-gray focus:ring-2 focus:ring-brand-blue focus:border-transparent outline-none"
                      />
                      <button
                        onClick={async () => {
                          if (!clientName) return;
                          await fetch("/api/public/waitlist", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              clientName,
                              clientEmail,
                              clientPhone,
                              serviceId: selectedServices[0]?.id || null,
                              barberId: selectedBarber?.id || null,
                              preferredDate: selectedDate,
                            }),
                          });
                          setShowWaitlist(false);
                          setWaitlistSubmitted(true);
                        }}
                        disabled={!clientName}
                        className="w-full py-2 bg-brand-blue text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                      >
                        Anotarme en lista de espera
                      </button>
                    </div>
                  )}
                  {waitlistSubmitted && (
                    <p className="text-green-400 text-sm mt-2">Listo! Te avisaremos cuando haya hora disponible.</p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                  {slots.map((slot) => {
                    const time = new Date(slot).toLocaleTimeString("es-CL", {
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    return (
                      <button
                        key={slot}
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-3 rounded-xl border text-sm font-medium transition-colors ${
                          selectedSlot === slot
                            ? "border-brand-blue bg-brand-blue text-white"
                            : "border-gray-200 text-brand-dark hover:border-brand-blue hover:text-brand-blue"
                        }`}
                      >
                        {time}
                        {spots[slot] != null && (
                          <span className={`block text-[10px] leading-tight ${
                            selectedSlot === slot ? "font-normal text-white/80" : spots[slot] === 1 ? "font-semibold text-red-500" : "font-normal text-brand-gray"
                          }`}>
                            {spots[slot]} {spots[slot] === 1 ? "cupo" : "cupos"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {error && <p className="mt-4 text-sm text-red-500 text-center">{error}</p>}

            <button
              onClick={() => { setError(""); setStep("details"); }}
              disabled={!selectedSlot}
              className="w-full mt-6 py-3 rounded-xl bg-brand-blue text-white font-bold hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Continuar
            </button>
          </div>
        )}

        {/* Step 4: Client details */}
        {step === "details" && (
          <div>
            <button onClick={() => setStep("datetime")} className="text-brand-gray hover:text-brand-blue text-sm mb-4 flex items-center gap-1">
              ← Volver
            </button>
            <h2 className="text-lg font-bold mb-1">Tus datos</h2>
            <p className="text-sm text-brand-gray mb-3">Ingresa tu informacion para confirmar la cita</p>

            {/* Summary card */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-brand-gray">Servicios</span>
                <span className="text-brand-dark font-medium">{selectedServices.map((s) => s.name).join(" + ")}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-brand-gray">Profesional</span>
                <span className="text-brand-dark font-medium">{selectedBarber?.name}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-brand-gray">Fecha</span>
                <span className="text-brand-dark">{new Date(selectedDate + "T12:00:00").toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-brand-gray">Hora</span>
                <span className="text-brand-dark font-bold">{new Date(selectedSlot).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-brand-gray">Duracion</span>
                <span className="text-brand-dark">{duracionVisible} min</span>
              </div>
              <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                <span className="text-brand-gray">Total</span>
                <span className="text-brand-blue font-bold text-lg">{formatCurrency(totalPrice)}</span>
              </div>
              {depositRequired && (
                <div className="mt-3 rounded-xl border border-brand-blue/20 bg-brand-blue/5 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-brand-dark">Abono para confirmar{depositMode === "percent" ? ` (${depositPercentage}%)` : ""}</span>
                    <span className="text-base font-bold text-brand-blue">{formatCurrency(resumenAbono(totalPrice, promoDescuento, calcularAbono(totalPrice, { mode: depositMode, percent: depositPercentage, fixed: depositFixed })).abono)}</span>
                  </div>
                  {promoDescuento > 0 && <div className="mt-2 text-brand-dark"><DesgloseAbono r={resumenAbono(totalPrice, promoDescuento, calcularAbono(totalPrice, { mode: depositMode, percent: depositPercentage, fixed: depositFixed }))} codigo={codigoPromo} /></div>}
                  <p className="mt-1 text-[11px] leading-relaxed text-brand-gray">{depositMessage || "Se cobra al confirmar la reserva. El resto se paga en el local."}</p>
                  {depositPolicy && <p className="mt-1 text-[10px] leading-snug text-brand-gray/80">{depositPolicy}</p>}
                </div>
              )}
            </div>

            <div className="space-y-4">
              {businessInfo?.id && (
                <div>
                  <label className="text-sm text-brand-gray mb-1 block">Código de reserva (opcional)</label>
                  <input
                    type="text"
                    value={clientCode}
                    maxLength={5}
                    autoCapitalize="characters"
                    onChange={async (e) => {
                      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
                      setClientCode(v); setCodeMsg("");
                      if (v.length === 5) {
                        try {
                          const res = await fetch(`/api/public/client-lookup?code=${encodeURIComponent(v)}&tenantId=${encodeURIComponent(businessInfo.id || "")}`);
                          const data = await res.json();
                          if (data.found) {
                            setClientName(data.client.name || ""); setClientPhone(data.client.phone || ""); if (data.client.email) setClientEmail(data.client.email);
                            setClientFound(true); setCodeMsg("ok");
                          } else setCodeMsg("no");
                        } catch { setCodeMsg("no"); }
                      }
                    }}
                    placeholder="Si ya agendaste antes, escribe tu código (ej. XFD4D)"
                    className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-3 font-mono uppercase tracking-widest text-brand-dark placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-brand-gray focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                  />
                  {codeMsg === "ok" && <p className="text-xs text-green-400 mt-1">Código válido. Datos prellenados.</p>}
                  {codeMsg === "no" && <p className="text-xs text-red-400 mt-1">No encontramos ese código. Revísalo o completa tus datos abajo.</p>}
                </div>
              )}
              <div>
                <label className="text-sm text-brand-gray mb-1 block">Email *</label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => { setClientEmail(e.target.value); setClientFound(false); }}
                  onBlur={async () => {
                    if (clientEmail && clientEmail.includes("@")) {
                      const res = await fetch(`/api/public/client-lookup?email=${encodeURIComponent(clientEmail)}`);
                      const data = await res.json();
                      if (data.found) {
                        setClientName(data.client.name);
                        setClientPhone(data.client.phone || "");
                        setClientFound(true);
                      }
                    }
                  }}
                  placeholder="tu@email.com (para confirmacion)"
                  required
                  className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-3 text-brand-dark placeholder:text-brand-gray focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 focus:outline-none"
                />
                {clientFound && (
                  <p className="text-xs text-green-400 mt-1">Bienvenido de vuelta! Datos prellenados.</p>
                )}
              </div>
              <div>
                <label className="text-sm text-brand-gray mb-1 block">Nombre *</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Tu nombre completo"
                  required
                  className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-3 text-brand-dark placeholder:text-brand-gray focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-sm text-brand-gray mb-1 block">Celular (WhatsApp) *</label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+56 9 XXXX XXXX"
                  required
                  className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-3 text-brand-dark placeholder:text-brand-gray focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-sm text-brand-gray mb-1 block">Direccion (opcional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Calle, numero, comuna"
                  className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-3 text-brand-dark placeholder:text-brand-gray focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 focus:outline-none"
                />
              </div>
            </div>

              <div className="mt-4">
                <label className="text-sm text-brand-gray mb-1 block">¿Tienes un cupón? (opcional)</label>
                <div className="flex gap-2">
                  <input type="text" value={codigoPromo} onChange={(e) => setCodigoPromo(e.target.value.toUpperCase().slice(0, 40))} placeholder="Escribe tu cupón" autoCapitalize="characters"
                    className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-2.5 font-mono text-brand-dark placeholder:font-sans placeholder:text-brand-gray focus:border-brand-blue focus:outline-none" />
                  <button type="button" onClick={revisarPromo} disabled={!codigoPromo.trim()} className="rounded-xl border border-brand-blue px-4 text-sm font-semibold text-brand-blue disabled:opacity-40">Aplicar</button>
                </div>
                {depositRequired && codigoPromo.trim() && <p className="mt-1.5 text-xs text-brand-gray">El descuento se aplica a tu cita; el abono se descuenta de lo que pagas en el local.</p>}
                {promoEstado && <p className={`mt-1.5 text-xs font-medium ${promoEstado.ok ? "text-emerald-600" : "text-red-500"}`}>{promoEstado.texto}</p>}
              </div>

            {preguntarOrigen && <div className="mt-4">
              <label className="text-sm text-brand-gray mb-1 block">¿Cómo nos conociste? (opcional)</label>
              <select value={heardFrom} onChange={(e) => setHeardFrom(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-brand-light/50 px-4 py-3 text-brand-dark focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 focus:outline-none">
                <option value="">Elige una opción</option>
                {HEARD_FROM.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>}

            <label className="mt-4 flex items-start gap-2 text-sm text-brand-gray">
              <input type="checkbox" checked={marketingConsent} onChange={(e) => setMarketingConsent(e.target.checked)} className="mt-0.5 h-4 w-4" />
              <span>Quiero recibir promociones y novedades de {businessName || "este negocio"} por WhatsApp (puedes desmarcarlo).</span>
            </label>
            <p className="mt-2 text-xs text-brand-gray">
              Usaremos tus datos para gestionar tu cita y avisarte sobre ella. {businessName || "El negocio"} es responsable de tus datos
              {process.env.NEXT_PUBLIC_LEGAL_PAGES_ENABLED !== "0" && (<> — <a href="/privacidad/clientes" target="_blank" rel="noopener noreferrer" className="underline">Aviso de privacidad</a></>)}.
            </p>

            {error && <p className={depositRequired ? "mt-3 rounded-lg border border-brand-blue/20 bg-brand-blue/5 px-3 py-2 text-center text-sm font-medium text-brand-dark" : "text-red-500 text-sm mt-3 text-center bg-red-50 rounded-lg py-2"}>{error}</p>}

            <button
              onClick={handleBook}
              disabled={!clientName.trim() || !clientPhone.trim() || !/^\S+@\S+\.\S+$/.test(clientEmail.trim()) || submitting}
              className="w-full mt-6 py-4 rounded-xl bg-brand-blue text-white font-bold text-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? "Procesando..." : depositRequired ? `Pagar abono ${formatCurrency(resumenAbono(totalPrice, promoDescuento, calcularAbono(totalPrice, { mode: depositMode, percent: depositPercentage, fixed: depositFixed })).abono)}` : "Confirmar Cita"}
            </button>
          </div>
        )}

        {/* Step 5: Confirmation */}
        {step === "confirmed" && (
          <div className="text-center py-12">
            {/* Show the business's own logo on the confirmation when it has one, so an
                independent professional (e.g. Saray) sees their own brand. Tenants with no
                logo get a neutral success mark instead of a mascot illustration. */}
            {businessLogoUrl ? (
              <img src={businessLogoUrl} alt={businessName || "Logo"} className="h-20 mx-auto mb-4 object-contain drop-shadow-lg" />
            ) : (
              <SuccessMark size={80} className="mb-4" />
            )}
            <h2 className="text-3xl font-bold mb-3">Cita Confirmada!</h2>
            <p className="text-brand-gray mb-6">Tu cita ha sido agendada exitosamente</p>

            <div className="bg-white border border-gray-200 rounded-xl p-6 text-left max-w-sm mx-auto mb-8">
              <p className="text-sm text-brand-gray mb-1">Servicios</p>
              <p className="text-brand-dark font-semibold mb-4">{selectedServices.map((s) => s.name).join(" + ")}</p>

              <p className="text-sm text-brand-gray mb-1">Profesional</p>
              <p className="text-brand-dark font-semibold mb-4">{selectedBarber?.name}</p>

              <p className="text-sm text-brand-gray mb-1">Fecha</p>
              <p className="text-brand-dark font-semibold mb-4">
                {selectedSlot ? new Date(selectedSlot).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : selectedDate}
              </p>

              <p className="text-sm text-brand-gray mb-1">Hora</p>
              <p className="text-brand-blue font-bold text-xl">
                {selectedSlot ? new Date(selectedSlot).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) : "—"}
              </p>

              {promoFinal && promoFinal.discount > 0 ? (
                <div className="mt-4 pt-4 border-t border-gray-100 space-y-1">
                  <div className="flex justify-between text-sm text-brand-gray"><span>Precio normal</span><span className="line-through">{formatCurrency(totalPrice)}</span></div>
                  <div className="flex justify-between text-sm font-medium text-emerald-600"><span>Cupón {promoFinal.code}</span><span>-{formatCurrency(promoFinal.discount)}</span></div>
                  <div className="flex justify-between"><span className="text-sm text-brand-gray">Pagas en el local</span><span className="text-lg text-brand-dark font-extrabold">{formatCurrency(totalPrice - promoFinal.discount)}</span></div>
                </div>
              ) : (
                <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between">
                  <span className="text-sm text-brand-gray">Total{promoFinal ? ` (cupón ${promoFinal.code})` : ""}</span>
                  <span className="text-brand-dark font-bold">{formatCurrency(totalPrice)}</span>
                </div>
              )}
            </div>

            {checkinCode && (
              <div className="mx-auto mb-6 max-w-sm rounded-xl border border-dashed border-brand-blue/60 p-4">
                <p className="text-xs text-brand-gray">Tu código de llegada: digítalo en el tótem del local</p>
                <p className="mt-1 text-4xl font-extrabold tracking-[0.3em] text-brand-dark">{checkinCode}</p>
              </div>
            )}

            {clientEmail && (
              <p className="text-sm text-gray-500 mb-6">
                Te enviamos un email de confirmacion a <strong className="text-gray-300">{clientEmail}</strong>
              </p>
            )}

            {/* Payment option */}
            {/* Online payment on the confirmation screen — hidden for now at Nico's
                request (clients pay in the shop). Flip ONLINE_PAYMENT_ON_CONFIRM to true
                to bring it back. */}
            {ONLINE_PAYMENT_ON_CONFIRM && totalPrice > 0 && appointmentId && (
              <div className="mb-6 p-4 bg-white border border-gray-200 rounded-xl">
                <p className="text-sm text-brand-gray mb-3">Quieres pagar ahora?</p>
                <button
                  onClick={async () => {
                    const res = await fetch("/api/payments/create-preference", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        appointmentId,
                        services: selectedServices.map((s) => ({ name: s.name, price: Number(s.price) })),
                        clientName,
                        clientEmail,
                        totalPrice,
                      }),
                    });
                    const data = await res.json();
                    if (data.initPoint) {
                      window.location.href = data.initPoint;
                    }
                  }}
                  className="w-full py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-colors mb-2"
                >
                  Pagar {formatCurrency(totalPrice)} con MercadoPago
                </button>
                <p className="text-xs text-gray-500 text-center">O puedes pagar directamente en el local</p>
              </div>
            )}

            <button
              onClick={() => {
                setStep("barber");
                setSelectedServices([]);
                setSelectedBarber(null);
                setSelectedSlot("");
                setClientName("");
                setClientEmail("");
                setClientPhone("");
                setNotes("");
                setClientFound(false);
                setShowWaitlist(false);
                setWaitlistSubmitted(false);
              }}
              className="px-6 py-3 rounded-xl border border-gray-200 text-brand-gray hover:border-brand-blue hover:text-brand-blue transition-colors"
            >
              Agendar otra cita
            </button>
          </div>
        )}
      </div>
      </div>

      {businessInfo?.id && <ResenasCarrusel tenantId={businessInfo.id} />}
      <AyudaWhatsapp phone={businessInfo?.phone} negocio={businessInfo?.name} />

      <div className="border-t border-gray-100 py-4 text-center text-xs text-brand-gray">
        re-booking · rebooking.cl
      </div>
    </div>
  );
}
