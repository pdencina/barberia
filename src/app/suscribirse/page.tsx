"use client";

import { useState, useEffect, useMemo } from "react";
import { netoMensualFor } from "@/lib/subscription-pricing";
import { ASISTENTES, ASISTENTE_EN_VENTA, esAsistente, mensualAsistente, type Asistente } from "@/lib/asistente-whatsapp";
import { evaluarPromo, montoPromo, algunaPromoVigente, codigoDePrepago, evaluarPrepago, montoPrepago, codigoDePrueba, evaluarPrueba } from "@/lib/promo-codigos";
import MetaPixel from "@/components/meta-pixel";
import { track, eventId, marketingPayload } from "@/lib/meta-pixel";
import { pasoEmbudo } from "@/lib/embudo-client";
import { Bricolage_Grotesque } from "next/font/google";
import { Check, ChevronDown, ShieldCheck, Mail, RefreshCw, Lock } from "lucide-react";

// Misma tipografía de títulos que la página de inicio.
const titulos = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"] });

// Textos de cada plan, tomados de la sección de precios de la página de inicio.
const INFO: Record<string, { ideal: string; incluye: string[]; marca?: string }> = {
  lite: { ideal: "Empezar hoy, sin compromiso.", marca: "Oferta de inicio", incluye: ["Agenda", "Oti, tu asistente", "Billetera y plan de ahorro", "Horarios y breaks"] },
  basic: { ideal: "Profesionales independientes.", incluye: ["Agenda y Dashboard", "60 confirmaciones WhatsApp", "60 correos de marketing", "Reportes básicos e informes semanales", "Oti y Billetera", "Importa tus clientes desde Excel"] },
  starter: { ideal: "Equipos que quieren crecer y ordenarse.", incluye: ["Acceso para cada profesional", "150 confirmaciones WhatsApp y 150 correos", "Mensajes masivos y cupones", "Fichas de clientes", "Reportes avanzados", "Modo Standby para tablet"] },
  pro: { ideal: "Negocios que necesitan control y automatización.", marca: "Más elegido", incluye: ["Todo lo de Starter, con 350 confirmaciones y correos", "Caja e integración con sistemas de pago", "Inventario y solicitud de insumos", "Fidelización y facturas", "Comisiones o arriendo de estación", "Personalización de colores"] },
};

interface Plan {
  plan: string;
  name: string;
  price_clp: number;
  max_professionals: number;
  included_professionals: number | null;
  extra_professional_price_clp: number | null;
  seat_prices?: Record<string, number> | null;
}

type BillingPeriod = "monthly" | "annual";

const IVA_RATE = 0.19;
const ANNUAL_DISCOUNT = 0.2;

function fmt(n: number) {
  return "$" + Math.round(n).toLocaleString("es-CL");
}

export default function SuscribirsePage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<string>("");
  const [professionals, setProfessionals] = useState(1);
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>("monthly");
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    rut_empresa: "",
    admin_name: "",
    admin_email: "",
    phone: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Invitacion de otro negocio (?ref=CODIGO). Solo se muestra con NEXT_PUBLIC_REFERIDOS=1; el servidor valida el codigo de nuevo.
  const [ref, setRef] = useState("");
  const [asistente, setAsistente] = useState<Asistente | "">("");
  const [verAsistente, setVerAsistente] = useState(false);
  useEffect(() => { const a = new URLSearchParams(window.location.search).get("asistente"); if (ASISTENTE_EN_VENTA && esAsistente(a)) setAsistente(a); }, []);
  // Código de promoción (también llega en el link: ?codigo=...). El servidor lo valida de nuevo.
  const [codigo, setCodigo] = useState("");
  const [hayPromo, setHayPromo] = useState(false);
  // Link privado de prueba (?prueba=...): se crea la cuenta en prueba 14 días sin pagar.
  const [prueba, setPrueba] = useState("");
  const [pruebaLista, setPruebaLista] = useState<string | null>(null);
  useEffect(() => {
    const pr = new URLSearchParams(window.location.search).get("prueba");
    if (pr) setPrueba(pr.slice(0, 60));
    setHayPromo(algunaPromoVigente());
    const c = new URLSearchParams(window.location.search).get("codigo");
    if (c) setCodigo(c.slice(0, 40));
  }, []);
  // El link de reservas sale del nombre, pero se puede cambiar (si ya está en uso, no quedan atrapados).
  const [slugEditado, setSlugEditado] = useState(false);
  const [refValido, setRefValido] = useState(false);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_REFERIDOS !== "1") return;
    const c = (new URLSearchParams(window.location.search).get("ref") || "").trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(c)) return;
    setRef(c);
    fetch(`/api/public/referido?code=${c}`).then((r) => r.json()).then((d) => setRefValido(!!d?.valido)).catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/plans")
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) {
          setError("No pudimos cargar los planes. Intenta de nuevo en unos minutos.");
          setLoadingPlans(false);
          return;
        }
        setPlans(data || []);
        if (data?.[0]) {
          // Preseleccion desde la landing: /suscribirse?plan=pro&seats=6&cycle=anual
          const q = new URLSearchParams(window.location.search);
          const wanted = (data as Plan[]).find((p) => p.plan === q.get("plan")) || (data as Plan[]).find((p) => p.plan !== "lite") || data[0];   // Lite nunca queda preseleccionado
          const included = wanted.included_professionals ?? wanted.max_professionals ?? 1;
          const seats = parseInt(q.get("seats") || "", 10);
          setSelectedPlan(wanted.plan);
          setProfessionals(
            Number.isFinite(seats) ? Math.min(wanted.max_professionals, Math.max(included, seats)) : (wanted.included_professionals || 1)
          );
          const cycle = (q.get("cycle") || "").toLowerCase();
          if (cycle === "anual" || cycle === "annual") setBillingPeriod("annual");
        }
        setLoadingPlans(false);
      })
      .catch(() => {
        setError("No pudimos cargar los planes. Intenta de nuevo en unos minutos.");
        setLoadingPlans(false);
      });
  }, []);

  const plan = plans.find((p) => p.plan === selectedPlan);

  const pricing = useMemo(() => {
    if (!plan) return null;
    const included = plan.included_professionals ?? plan.max_professionals;
    const extraCount = Math.max(0, professionals - included);
    const netoMensual = netoMensualFor(plan, professionals);
    const totalMensual = Math.round(netoMensual * (1 + IVA_RATE));
    const totalAnual = Math.round(totalMensual * 12 * (1 - ANNUAL_DISCOUNT));
    return {
      extraCount,
      totalMensual,
      totalAnual,
      total: plan.plan === "lite" ? totalMensual : billingPeriod === "annual" ? totalAnual : totalMensual,
    };
  }, [plan, professionals, billingPeriod]);

  const selectPlan = (p: Plan) => {
    setSelectedPlan(p.plan);
    setProfessionals(p.included_professionals || 1);
  };

  const decProf = () => {
    if (!plan) return;
    const included = plan.included_professionals ?? plan.max_professionals;
    setProfessionals((n) => Math.max(included, n - 1));
  };
  const incProf = () => {
    if (!plan) return;
    setProfessionals((n) => Math.min(plan.max_professionals, n + 1));
  };

  const slugify = (v: string) =>
    v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  // Embudo de ventas (solo visitas por link de vendedor o creador): abrio el formulario y empezo a llenarlo.
  useEffect(() => { pasoEmbudo("checkout_open"); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!selectedPlan) {
      setError("Selecciona un plan");
      return;
    }
    if (!form.name || !form.admin_email || !form.admin_name) {
      setError("Completa los datos obligatorios");
      return;
    }

    const slug = (slugEditado ? slugify(form.slug) : slugify(form.name));
    if (!slug) {
      setError("Escribe tu link de reservas con letras o números");
      return;
    }

    setSubmitting(true);
    try {
      pasoEmbudo("pay_click", selectedPlan);
      // Medición de anuncios (apagada si no hay Píxel). El servidor repite este evento con el mismo id (CAPI).
      const checkoutId = eventId("checkout");
      let marketing: Record<string, string> = {};
      try { marketing = { ...marketingPayload(), checkout_event_id: checkoutId }; } catch {}
      track("InitiateCheckout", { value: conPromo ?? (pricing ? total : undefined), currency: "CLP", content_name: selectedPlan }, checkoutId);
      const res = await fetch("/api/checkout/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          slug,
          plan: selectedPlan,
          professionals,
          billing_period: billingPeriod,
          ...(ref ? { ref } : {}),
          ...(prueba ? { prueba, billing_period: "monthly" } : {}),
          ...(!prueba && codigo.trim() && !lite ? { promo_code: codigo.trim() } : {}),
          ...(!prueba && asistente && !lite ? { whatsapp_addon: asistente } : {}),
          marketing,
        }),
      });
      const data = await res.json();
      setSubmitting(false);

      if (!res.ok) {
        pasoEmbudo("pay_error");
        setError(data.error || "No se pudo iniciar el pago");
        return;
      }

      if (data.prueba) { setPruebaLista(data.email || form.admin_email); window.scrollTo(0, 0); return; }
      // Redirect to Mercado Pago to authorize the recurring subscription
      window.location.href = data.initPoint;
    } catch (err) {
      setSubmitting(false);
      setError("Error de conexión. Intenta de nuevo.");
    }
  };

  const lite = plan?.plan === "lite";
  const incluidos = plan ? plan.included_professionals ?? plan.max_professionals : 1;
  const neto = plan ? netoMensualFor(plan, professionals) : 0;
  const extraMes = lite ? 0 : mensualAsistente(asistente);
  const extra = extraMes * (billingPeriod === "annual" ? 12 : 1);
  const total = pricing ? pricing.total + extra : 0;
  const esPrepago = !!codigoDePrepago(codigo) && !lite;
  const esPrueba = !!codigoDePrueba(codigo) && !lite;
  const promo = codigo.trim() && plan && !lite ? (esPrueba ? evaluarPrueba(codigo, plan.plan, billingPeriod) : esPrepago ? evaluarPrepago(codigo, plan.plan) : evaluarPromo(codigo, plan.plan, billingPeriod)) : null;
  const totalPrepago = esPrepago && promo?.ok && pricing ? montoPrepago(pricing.totalMensual) + extraMes * 3 : null;
  const pruebaOk = esPrueba && !!promo?.ok;
  const planConPromo = !esPrepago && !esPrueba && promo?.ok && pricing ? montoPromo(pricing.totalMensual) : null;
  const conPromo = totalPrepago ?? (planConPromo !== null ? planConPromo + extraMes : null);
  const slugVisible = slugEditado ? form.slug : slugify(form.name);
  const campo = "h-12 w-full rounded-xl border border-[#D5E5E3] bg-white px-4 text-sm text-[#10201F] placeholder:text-[#8A9A98] focus:border-transparent focus:outline-none focus:ring-2 focus:ring-[#0A6E6B]";
  const etiqueta = "mb-1.5 block text-xs font-semibold text-[#14403E]";
  const nombreCampo = (k: keyof typeof form, texto: string, tipo = "text", requerido = true, ejemplo = "") => (
    <div>
      <label htmlFor={`s-${k}`} className={etiqueta}>{texto}</label>
      <input id={`s-${k}`} type={tipo} placeholder={ejemplo} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required={requerido} className={campo} />
    </div>
  );
  const paso = (n: number, texto: string) => (
    <h2 className={`${titulos.className} flex items-center gap-2.5 text-lg font-bold text-[#10201F]`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0A6E6B] text-sm text-white">{n}</span>{texto}
    </h2>
  );

  if (pruebaLista) return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B1F1E] px-4 text-white" style={{ colorScheme: "dark" }}>
      <div className="w-full max-w-md text-center">
        <img src="/logo-horizontal.png" alt="re-booking" className="mx-auto h-8 w-auto brightness-0 invert" />
        <p className="mt-10 text-xs font-semibold uppercase tracking-[0.3em] text-[#7CF0C8]">Tu prueba está lista</p>
        <h1 className={`${titulos.className} mt-3 text-4xl font-extrabold leading-tight`}>14 días gratis<br />empiezan hoy.</h1>
        <p className="mt-4 text-sm text-white/70">Te enviamos tu usuario y contraseña a <b className="text-white">{pruebaLista}</b>. Revisa también la carpeta de spam.</p>
        <a href="/login" className={`${titulos.className} mt-8 flex h-14 items-center justify-center rounded-2xl bg-[#19B58A] text-base font-extrabold text-white hover:bg-[#12A27B]`}>Entrar a mi cuenta</a>
        <p className="mt-4 text-xs text-white/50">Sin tarjeta. Cuando quieras, activas tu plan desde adentro con 2 meses al 40% y el 3.º gratis.</p>
      </div>
    </div>
  );

  return (
    <>
    <MetaPixel viewContent="Planes re-booking" />
    <div className="relative isolate min-h-screen overflow-hidden bg-[#F4FAF9] text-[#10201F]" style={{ colorScheme: "light" }}>
      <style>{`@keyframes rbSusc{from{transform:translate3d(0,0,0) rotate(0)}to{transform:translate3d(22px,-30px,0) rotate(24deg)}}.rb-susc{animation:rbSusc 16s ease-in-out infinite alternate}@media (prefers-reduced-motion:reduce){.rb-susc{animation:none}}`}</style>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <span className="rb-susc absolute -left-16 top-24 h-48 w-48 rounded-full bg-[#14B8A6]/10" />
        <span className="rb-susc absolute right-[6%] top-12 h-20 w-20 rounded-3xl border-4 border-[#0A6E6B]/10" style={{ animationDelay: "-6s" }} />
        <span className="rb-susc absolute -right-20 top-[55%] h-64 w-64 rounded-full bg-[#FFC857]/15" style={{ animationDelay: "-11s" }} />
        <span className="rb-susc absolute bottom-16 left-[8%] h-16 w-16 rounded-full border-4 border-[#14B8A6]/20" style={{ animationDelay: "-3s" }} />
      </div>

      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-5">
        <a href="/" aria-label="Volver al inicio"><img src="/logo-horizontal.png" alt="re-booking" className="h-8 w-auto" /></a>
        <a href="/login" className="rounded-xl border border-[#D5E5E3] bg-white px-4 py-2 text-sm font-semibold text-[#0A6E6B] hover:border-[#0A6E6B]">Iniciar sesión</a>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className={`${titulos.className} text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl`}>{prueba ? <>Prueba re-booking<br /><span className="text-[#0A6E6B]">14 días gratis.</span></> : <>Contrata re-booking.<br /><span className="text-[#0A6E6B]">Un solo sistema.</span></>}</h1>
            <p className="mt-3 max-w-lg text-sm text-[#5C6E6C] sm:text-base">{prueba ? "Elige el plan que quieres probar, cuántos profesionales son y completa tus datos. Sin tarjeta: tu acceso llega a tu correo." : "Elige tu plan, completa tus datos y paga con Mercado Pago. Tus datos de acceso llegan a tu correo."}</p>
          </div>
          <img src="/landing-nuevo/assets/oti-thumbsup.png" alt="" className="hidden h-40 w-auto sm:block" />
        </div>
        {refValido && <p className="mt-4 rounded-xl border border-[#0A6E6B]/30 bg-white px-4 py-3 text-sm">Llegaste por la invitación de otro negocio de re-booking: tienes 50% de descuento en tus primeros 2 meses (plan mensual).</p>}
      </div>

      <form onSubmit={handleSubmit} onFocusCapture={(ev) => { const t = ev.target as unknown as HTMLInputElement; if (!["text", "email", "tel"].includes(t.type)) return; if (!(window as any).__rbFormStarted) { (window as any).__rbFormStarted = true; pasoEmbudo("form_started"); } }}
        className="mx-auto grid max-w-6xl gap-6 px-4 pb-12 lg:grid-cols-[1.35fr_1fr] lg:items-start">

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {paso(1, "Elige tu plan")}
            {!lite && !prueba && (
              <div className="flex rounded-full border border-[#D5E5E3] bg-white p-1">
                {([["monthly", "Mensual"], ["annual", "Anual −20%"]] as const).map(([v, n]) => (
                  <button key={v} type="button" aria-pressed={billingPeriod === v} onClick={() => setBillingPeriod(v)}
                    className={`rounded-full px-4 py-2 text-xs font-bold transition ${billingPeriod === v ? "bg-[#0A6E6B] text-white" : "text-[#14403E]"}`}>{n}</button>
                ))}
              </div>
            )}
          </div>

          {loadingPlans ? (
            <p className="rounded-2xl bg-white p-6 text-sm text-[#5C6E6C]">Cargando planes…</p>
          ) : (
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              {plans.filter((p) => !prueba || p.plan !== "lite").map((p) => {
                const info = INFO[p.plan];
                const activo = selectedPlan === p.plan;
                const esLitePlan = p.plan === "lite";
                return (
                  <label key={p.plan} className={`relative flex cursor-pointer flex-col rounded-2xl border-2 p-4 transition focus-within:ring-2 focus-within:ring-[#0A6E6B] focus-within:ring-offset-2 ${
                    esLitePlan ? `text-white ${activo ? "border-[#FFC857] shadow-xl shadow-[#0A6E6B]/30" : "border-transparent"}`
                    : activo ? "border-[#0A6E6B] bg-white shadow-xl shadow-[#0A6E6B]/15" : "border-[#E0ECEA] bg-white hover:border-[#7CC6C2]"}`}
                    style={esLitePlan ? { background: "linear-gradient(160deg,#0A6E6B 0%,#0F9A84 62%,#19B58A 100%)" } : undefined}>
                    <input type="radio" name="plan" checked={activo} onChange={() => selectPlan(p)} className="sr-only" />
                    {info?.marca && <span className="absolute -top-2.5 left-4 rounded-full bg-[#FFC857] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#5A3A00]">{info.marca}</span>}
                    <span className="flex items-center justify-between gap-2">
                      <span className={`${titulos.className} text-lg font-extrabold uppercase`}>{p.name}</span>
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${activo ? (esLitePlan ? "border-white bg-white text-[#0A6E6B]" : "border-[#0A6E6B] bg-[#0A6E6B] text-white") : esLitePlan ? "border-white/60 text-transparent" : "border-[#C5DAD8] text-transparent"}`}><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                    </span>
                    <span className="mt-2 block">
                      <span className={`${titulos.className} text-3xl font-extrabold tracking-tight ${esLitePlan ? "" : "text-[#0A6E6B]"}`}>{esLitePlan ? fmt(1000) : fmt(p.price_clp)}</span>
                      <span className={`mt-0.5 block text-xs ${esLitePlan ? "text-white/85" : "text-[#5C6E6C]"}`}>{esLitePlan ? "Pago único · IVA incluido" : `+ IVA al mes · ${(p.included_professionals || 1) > 1 ? `desde ${p.included_professionals} profesionales` : "1 profesional"}`}</span>
                    </span>
                    {info && <span className={`mt-2 block text-xs font-semibold ${esLitePlan ? "text-white" : "text-[#14403E]"}`}>{info.ideal}</span>}
                    {/* En el celular el detalle se abre solo en el plan elegido, para no alargar la página. */}
                    <span className={`mt-2 space-y-1 ${activo ? "block" : "hidden sm:block"}`}>
                      {info?.incluye.map((x) => (
                        <span key={x} className={`flex items-start gap-1.5 text-xs leading-snug ${esLitePlan ? "text-white/95" : "text-[#3F5351]"}`}><Check className={`mt-0.5 h-3 w-3 flex-shrink-0 ${esLitePlan ? "text-[#FFE08A]" : "text-[#14B8A6]"}`} strokeWidth={3} />{x}</span>
                      ))}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {plan && !lite && plan.max_professionals > incluidos && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E0ECEA] bg-white p-4">
              <div>
                <p className={`${titulos.className} text-base font-bold`}>¿Cuántos profesionales?</p>
                <p className="text-xs text-[#5C6E6C]">{incluidos} incluidos en el plan {plan.name} · hasta {plan.max_professionals}</p>
                {plan.seat_prices?.["6"] ? <p className="mt-1 text-xs font-semibold text-[#9A6400]">Con 6 profesionales tienes precio especial: {fmt(plan.seat_prices["6"])} + IVA al mes.</p> : null}
              </div>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Quitar un profesional" onClick={decProf} disabled={professionals <= incluidos} className="h-11 w-11 rounded-xl border border-[#C5DAD8] text-xl font-bold text-[#0A6E6B] disabled:opacity-30">–</button>
                <span className={`${titulos.className} w-8 text-center text-2xl font-extrabold`}>{professionals}</span>
                <button type="button" aria-label="Agregar un profesional" onClick={incProf} disabled={professionals >= plan.max_professionals} className="h-11 w-11 rounded-xl bg-[#0A6E6B] text-xl font-bold text-white disabled:opacity-30">+</button>
              </div>
            </div>
          )}

          {ASISTENTE_EN_VENTA && plan && !lite && !prueba && (
            <div className="rounded-2xl border border-[#E0ECEA] bg-white">
              {/* Cerrado ocupa una línea y muestra lo elegido; la flecha lo despliega. */}
              <button type="button" aria-expanded={verAsistente} aria-controls="s-asistente" onClick={() => setVerAsistente((v) => !v)} className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6E6B]">
                <span className="min-w-0">
                  <span className={`${titulos.className} block text-sm font-bold`}>Asistente de WhatsApp <span className="text-xs font-semibold text-[#5C6E6C]">(opcional)</span></span>
                  <span className={`block text-xs ${asistente ? "font-semibold text-[#0A6E6B]" : "text-[#5C6E6C]"}`}>{asistente ? `${ASISTENTES[asistente].confirmaciones} confirmaciones · ${fmt(ASISTENTES[asistente].neto)} + IVA al mes` : `Desde ${fmt(ASISTENTES.wa130.neto)} + IVA al mes`}</span>
                </span>
                <ChevronDown className={`h-5 w-5 flex-shrink-0 text-[#0A6E6B] transition-transform ${verAsistente ? "rotate-180" : ""}`} />
              </button>
              {verAsistente && (
                <fieldset id="s-asistente" className="space-y-1.5 border-t border-[#E0ECEA] px-4 py-3">
                  <legend className="sr-only">Asistente de WhatsApp</legend>
                  <p className="text-xs text-[#5C6E6C]">Un chat que atiende a tus clientes por WhatsApp. Después de comprar te contactamos para conectar tu número.</p>
                  {([["", "Sin asistente", "$0"], ...(Object.keys(ASISTENTES) as Asistente[]).map((k) => [k, `${ASISTENTES[k].confirmaciones} confirmaciones al mes`, `${fmt(ASISTENTES[k].neto)} + IVA`])] as [Asistente | "", string, string][]).map(([v, titulo, precio]) => (
                    <label key={v || "no"} className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs transition focus-within:ring-2 focus-within:ring-[#0A6E6B] ${asistente === v ? "border-[#0A6E6B] bg-[#F4FAF9]" : "border-[#E0ECEA] hover:border-[#7CC6C2]"}`}>
                      <span className="flex items-center gap-2 font-semibold text-[#14403E]">
                        <input type="radio" name="asistente" checked={asistente === v} onChange={() => { setAsistente(v); setVerAsistente(false); }} className="accent-[#0A6E6B]" />{titulo}
                      </span>
                      <span className="font-bold tabular-nums text-[#0A6E6B]">{precio}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </div>
          )}
        </section>

        <section className="min-w-0 space-y-4">
          <div className="space-y-3 rounded-3xl border border-[#E0ECEA] bg-white p-5 shadow-xl shadow-[#0A6E6B]/10">
            {paso(2, "Tus datos")}
            {nombreCampo("name", "Nombre del negocio", "text", true, "Ej: Barbería Central")}
            <div>
              <label htmlFor="s-slug" className={etiqueta}>Tu link de reservas</label>
              <div className="flex h-12 items-center rounded-xl border border-[#D5E5E3] bg-white pl-4 focus-within:ring-2 focus-within:ring-[#0A6E6B]">
                <span className="text-sm text-[#8A9A98]">re-booking.cl/</span>
                <input id="s-slug" type="text" value={slugVisible} placeholder="tu-negocio" autoCapitalize="none"
                  onChange={(e) => { setSlugEditado(true); setForm({ ...form, slug: e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") }); }}
                  className="h-full min-w-0 flex-1 rounded-r-xl bg-transparent pr-3 text-sm font-semibold text-[#10201F] focus:outline-none" />
              </div>
            </div>
            {nombreCampo("admin_name", "Tu nombre completo")}
            {nombreCampo("admin_email", "Correo (ahí llega tu acceso)", "email", true, "tu@correo.com")}
            <div className="grid grid-cols-2 gap-3">
              {nombreCampo("phone", "Teléfono (opcional)", "tel", false, "+56 9…")}
              {nombreCampo("rut_empresa", "RUT empresa (opcional)", "text", false)}
            </div>
          </div>

          <div className="space-y-4 rounded-3xl bg-[#0E2F2D] p-5 text-white shadow-xl">
            <h2 className={`${titulos.className} flex items-center gap-2.5 text-lg font-bold`}><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFC857] text-sm text-[#5A3A00]">3</span>{prueba ? "Crea tu prueba" : "Paga y listo"}</h2>
            {plan && pricing && (
              <div className="space-y-1.5 text-sm">
                <p className="font-semibold">Plan {plan.name}{lite ? "" : ` · ${professionals} ${professionals === 1 ? "profesional" : "profesionales"}`}</p>
                {!lite && billingPeriod === "monthly" && (
                  <>
                    <p className="flex justify-between text-white/75"><span>Valor mensual</span><span className="tabular-nums">{fmt(neto)}</span></p>
                    <p className="flex justify-between text-white/75"><span>IVA (19%)</span><span className="tabular-nums">{fmt(pricing.totalMensual - neto)}</span></p>
                  </>
                )}
                {!lite && billingPeriod === "annual" && (
                  <>
                    <p className="flex justify-between text-white/75"><span>12 meses, IVA incluido</span><span className="tabular-nums">{fmt(pricing.totalMensual * 12)}</span></p>
                    <p className="flex justify-between text-[#7CF0C8]"><span>Descuento anual (20%)</span><span className="tabular-nums">−{fmt(pricing.totalMensual * 12 - pricing.totalAnual)}</span></p>
                  </>
                )}
                {extra > 0 && asistente && (
                  <p className="flex justify-between gap-3 text-white/75"><span>{ASISTENTES[asistente].nombre} de WhatsApp{billingPeriod === "annual" ? " (12 meses)" : ""}, IVA incl.</span><span className="tabular-nums">{fmt(extra)}</span></p>
                )}
                <p className="flex items-end justify-between border-t border-white/15 pt-2">
                  <span className="text-white/80">{prueba ? "Hoy pagas (14 días gratis)" : lite ? "Pago único" : pruebaOk ? "Hoy pagas" : totalPrepago !== null ? "Pago único (3 meses)" : billingPeriod === "annual" ? "Total anual" : conPromo !== null ? "Hoy pagas" : "Total mensual"}</span>
                  <span className={`${titulos.className} text-3xl font-extrabold tabular-nums`}>{prueba || pruebaOk ? fmt(0) : fmt(conPromo ?? total)}</span>
                </p>
                <p className="text-right text-[11px] text-white/60">IVA incluido{!lite && billingPeriod === "annual" ? ` · equivale a ${fmt(total / 12)} al mes` : ""}</p>
              </div>
            )}

            {hayPromo && !lite && !prueba && (
              <div className="space-y-2">
                <label htmlFor="s-codigo" className="block text-xs font-semibold text-white/80">¿Tienes un código de promoción?</label>
                <input id="s-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value.slice(0, 40))} placeholder="Escribe tu código" autoCapitalize="none"
                  className="h-11 w-full rounded-xl border border-white/20 bg-white px-3 text-sm font-semibold text-[#10201F] focus:outline-none focus:ring-2 focus:ring-[#FFC857]" />
                {promo && !promo.ok && <p className="text-xs font-semibold text-[#FFC857]">{promo.motivo}</p>}
                {pruebaOk && pricing && (
                  <ul className="space-y-1 rounded-xl bg-white/10 p-3 text-xs">
                    <li className="font-bold text-[#7CF0C8]">Código {promo?.ok ? promo.codigo : ""} aplicado: 14 días gratis</li>
                    <li className="flex justify-between gap-3"><span>Hoy (inscribes tu tarjeta)</span><b className="tabular-nums">{fmt(0)}</b></li>
                    <li className="flex justify-between gap-3"><span>Desde el día 15</span><b className="tabular-nums">{fmt(pricing.totalMensual + extraMes)} al mes</b></li>
                    <li className="text-white/70">Si cancelas antes del día 14 no se cobra nada.</li>
                  </ul>
                )}
                {totalPrepago !== null && pricing && (
                  <ul className="space-y-1 rounded-xl bg-white/10 p-3 text-xs">
                    <li className="font-bold text-[#7CF0C8]">Código {promo?.ok ? promo.codigo : ""} aplicado: pagas 3 meses de una vez</li>
                    <li className="flex justify-between gap-3"><span>Meses 1 y 2 (40% menos)</span><b className="tabular-nums">{fmt(montoPrepago(pricing.totalMensual))}</b></li>
                    <li className="flex justify-between gap-3"><span>Mes 3</span><b className="tabular-nums">Gratis</b></li>
                    {extraMes > 0 && <li className="flex justify-between gap-3"><span>Asistente de WhatsApp (3 meses)</span><b className="tabular-nums">{fmt(extraMes * 3)}</b></li>}
                    <li className="flex justify-between gap-3"><span>Después de los 3 meses</span><b className="tabular-nums">{fmt(pricing.totalMensual + extraMes)} al mes</b></li>
                  </ul>
                )}
                {planConPromo !== null && pricing && (
                  <ul className="space-y-1 rounded-xl bg-white/10 p-3 text-xs">
                    <li className="font-bold text-[#7CF0C8]">Código {promo?.ok ? promo.codigo : ""} aplicado</li>
                    <li className="flex justify-between gap-3"><span>Hoy y mes 2</span><b className="tabular-nums">{fmt(planConPromo + extraMes)} al mes</b></li>
                    <li className="flex justify-between gap-3"><span>{extraMes ? "Mes 3: plan gratis, solo el asistente" : "Mes 3: gratis, no se cobra"}</span><b className="tabular-nums">{fmt(extraMes)}</b></li>
                    <li className="flex justify-between gap-3"><span>Mes 4</span><b className="tabular-nums">{fmt(planConPromo + extraMes)}</b></li>
                    <li className="flex justify-between gap-3"><span>Desde el mes 5</span><b className="tabular-nums">{fmt(pricing.totalMensual + extraMes)} al mes</b></li>
                  </ul>
                )}
              </div>
            )}

            {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-700">{error}</p>}

            <button type="submit" disabled={submitting || loadingPlans}
              className={`${titulos.className} flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#19B58A] text-base font-extrabold text-white shadow-lg shadow-black/25 transition hover:bg-[#12A27B] disabled:opacity-50`}>
              <Lock className="h-4 w-4" /> {prueba ? (submitting ? "Creando tu cuenta…" : "Empezar mis 14 días gratis") : submitting ? "Redirigiendo a Mercado Pago…" : "Continuar con Mercado Pago"}
            </button>

            <p className="text-center text-[11px] leading-relaxed text-white/70">
              {prueba
                ? "Hoy no pagas nada ni inscribes tarjeta. Si te gusta, activas tu plan desde adentro: 2 meses con 40% de descuento y el 3.º gratis."
                : lite
                ? "Pagas $1.000 una sola vez con Mercado Pago. No se renueva ni se cobra nada más."
                : billingPeriod === "annual"
                ? "Pagas una sola vez por todo el año con Mercado Pago. Te avisaremos por email antes de que venza para que renueves cuando quieras."
                : "Autorizarás a Mercado Pago a cobrar tu suscripción automáticamente cada mes. Usa el mismo email de tu cuenta de Mercado Pago. Puedes cancelarla cuando quieras."}
            </p>
            <ul className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center text-[10px] text-white/75">
              <li className="flex flex-col items-center gap-1"><ShieldCheck className="h-4 w-4 text-[#7CF0C8]" />{prueba ? "Sin tarjeta" : "Pago seguro"}</li>
              <li className="flex flex-col items-center gap-1"><Mail className="h-4 w-4 text-[#7CF0C8]" />Acceso por correo</li>
              <li className="flex flex-col items-center gap-1"><RefreshCw className="h-4 w-4 text-[#7CF0C8]" />{prueba ? "14 días gratis" : lite ? "Sin renovación" : billingPeriod === "annual" ? "Sin cobro automático" : "Cancela cuando quieras"}</li>
            </ul>
          </div>
        </section>
      </form>
    </div>
    </>
  );
}
