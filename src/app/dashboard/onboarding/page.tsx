"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { Spinner, SpinnerInline } from "@/components/ui/spinner";
import { compressImage } from "@/lib/image-compress";
import { BUSINESS_CATEGORIES } from "@/lib/business-categories";
import {
  PartyPopper,
  Building2,
  Users,
  Scissors,
  Clock,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Plus,
  Check,
  Phone,
  Globe,
  AtSign,
  MapPin,
  ImagePlus,
} from "lucide-react";

// Item 37 (Nico, 27-sep): wizard de bienvenida para negocios nuevos.
//
// 6 pasos: Bienvenida -> Datos del negocio -> Equipo -> Servicios -> Horarios -> Final.
// Todo se guarda en la base real a medida que se avanza (no en localStorage), reusando los
// mismos endpoints que ya usa Configuracion/Servicios/Equipo, para que si el usuario cierra
// la pestaña a mitad de camino, lo que ya cargo no se pierda y pueda seguir donde iba (el
// paso actual se guarda en tenants.onboarding_step via /api/onboarding).
const TOTAL_STEPS = 6;
const dayNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const PASOS = ["Inicio", "Negocio", "Equipo", "Servicios", "Horarios", "Listo"];
const DIAS_ORDEN = [1, 2, 3, 4, 5, 6, 0]; // la semana se muestra desde el lunes

const CAMPO = "w-full rounded-xl border border-transparent bg-gray-100/80 dark:bg-white/5 px-4 py-3 text-sm text-brand-dark dark:text-gray-100 outline-none transition placeholder:text-gray-400 focus:border-brand-blue focus:bg-white dark:focus:bg-transparent focus:ring-4 focus:ring-brand-blue/10";
const PRINCIPAL = "group inline-flex items-center justify-center gap-2 rounded-full bg-brand-blue px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-blue/25 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-brand-blue/30 disabled:translate-y-0 disabled:opacity-60";
const SECUNDARIO = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-blue/30 px-4 py-3 text-sm font-semibold text-brand-blue transition hover:bg-brand-blue/10 disabled:opacity-60";

interface DaySchedule {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

interface Professional {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
}

interface ServiceRow {
  id: string;
  name: string;
  price: number;
  duration: number;
}

export default function OnboardingPage() {
  const { tenant, loading: tenantLoading } = useTenant();
  const { showToast } = useToast();
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [saving, setSaving] = useState(false);

  // Paso 2: Datos del negocio
  const [businessData, setBusinessData] = useState({ name: "", address: "", phone: "", website: "", social_media: "", business_category: "" });
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Paso 3: Equipo
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [newPro, setNewPro] = useState({ name: "", email: "", phone: "" });
  const [addingPro, setAddingPro] = useState(false);

  // Paso 4: Servicios
  const [services, setServices] = useState<ServiceRow[]>([]);
  const [loadingServices, setLoadingServices] = useState(false);
  const [newService, setNewService] = useState({ name: "", price: "", duration: "30" });
  const [addingService, setAddingService] = useState(false);

  // Paso 5: Horarios
  const [hours, setHours] = useState<DaySchedule[]>(
    dayNames.map((_, i) => ({ day_of_week: i, open_time: "10:00", close_time: "21:00", is_closed: i === 0 }))
  );

  // Retomar donde quedo (tenants.onboarding_step) apenas se conoce el tenant.
  useEffect(() => {
    if (tenantLoading || !tenant || initialized) return;
    if (tenant.onboarding_completed) {
      router.replace("/dashboard");
      return;
    }
    setStep(Math.min(Math.max(tenant.onboarding_step || 0, 0), TOTAL_STEPS - 1));
    setBusinessData((prev) => ({ ...prev, name: tenant.name || "" }));
    setInitialized(true);
  }, [tenantLoading, tenant, initialized, router]);

  // Cargar equipo cuando se llega al paso 3
  useEffect(() => {
    if (step !== 2 || !tenant?.id) return;
    setLoadingTeam(true);
    fetch(`/api/barberos?tenantId=${tenant.id}`)
      .then((r) => r.json())
      .then((data) => setProfessionals(Array.isArray(data) ? data.filter((p: Professional) => p.role === "barber") : []))
      .finally(() => setLoadingTeam(false));
  }, [step, tenant?.id]);

  // Cargar servicios cuando se llega al paso 4
  useEffect(() => {
    if (step !== 3 || !tenant?.id) return;
    setLoadingServices(true);
    fetch(`/api/services?all=true&tenantId=${tenant.id}`)
      .then((r) => r.json())
      .then((data) => setServices(Array.isArray(data) ? data : []))
      .finally(() => setLoadingServices(false));
  }, [step, tenant?.id]);

  const persistStep = useCallback(
    async (nextStep: number, completed = false) => {
      if (!tenant?.id) return;
      try {
        await fetch("/api/onboarding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId: tenant.id, step: nextStep, completed }),
        });
      } catch {
        // No bloquea la navegacion del wizard si esto falla — solo significa que, si
        // cierra la pestaña ahora, retomaria un paso antes de donde realmente iba.
      }
    },
    [tenant?.id]
  );

  const goNext = async () => {
    const next = Math.min(step + 1, TOTAL_STEPS - 1);
    setStep(next);
    await persistStep(next);
  };

  const goBack = () => {
    setStep((s) => Math.max(s - 1, 0));
  };

  const saveBusinessStep = async () => {
    if (!tenant?.id) return;
    if (!businessData.name.trim()) {
      showToast("El nombre del negocio es obligatorio", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings/business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant.id, business: businessData }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => ({}));
        showToast(result.error || "No se pudo guardar", "error");
        return;
      }
      await goNext();
    } catch {
      showToast("No se pudo guardar. Revisa tu conexion.", "error");
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    if (!original || !tenant?.id) return;
    if (!original.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(original.name)) {
      showToast("El archivo debe ser una imagen (JPG, PNG, WEBP)", "error");
      e.target.value = "";
      return;
    }
    setUploadingLogo(true);
    try {
      const file = await compressImage(original, { maxBytes: 5 * 1024 * 1024 });
      const form = new FormData();
      form.append("file", file);
      form.append("tenantId", tenant.id);
      const res = await fetch("/api/settings/logo", { method: "POST", body: form });
      const result = await res.json();
      if (res.ok) {
        setLogoUrl(result.url);
        showToast("Logo subido", "success");
      } else {
        showToast(result.error || "Error al subir logo", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "No se pudo procesar la imagen", "error");
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  const addProfessional = async () => {
    if (!tenant?.id) return;
    if (!newPro.name.trim() || !newPro.email.trim()) {
      showToast("Nombre y email son obligatorios", "error");
      return;
    }
    setAddingPro(true);
    try {
      const res = await fetch("/api/barberos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newPro, role: "barber", tenantId: tenant.id }),
      });
      const result = await res.json();
      if (!res.ok) {
        showToast(result.error || "No se pudo agregar", "error");
        return;
      }
      setProfessionals((prev) => [...prev, { id: result.id, name: newPro.name, email: newPro.email, phone: newPro.phone, role: "barber" }]);
      setNewPro({ name: "", email: "", phone: "" });
      showToast("Profesional agregado. Le enviamos sus credenciales por email.", "success");
    } catch {
      showToast("No se pudo agregar. Revisa tu conexion.", "error");
    } finally {
      setAddingPro(false);
    }
  };

  const addService = async () => {
    if (!tenant?.id) return;
    if (!newService.name.trim() || !newService.price) {
      showToast("Nombre y precio son obligatorios", "error");
      return;
    }
    setAddingService(true);
    try {
      const res = await fetch("/api/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newService.name,
          price: parseInt(newService.price, 10),
          duration: parseInt(newService.duration, 10) || 30,
          tenantId: tenant.id,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        showToast(result.error || "No se pudo agregar", "error");
        return;
      }
      setServices((prev) => [...prev, result]);
      setNewService({ name: "", price: "", duration: "30" });
    } catch {
      showToast("No se pudo agregar. Revisa tu conexion.", "error");
    } finally {
      setAddingService(false);
    }
  };

  const updateDay = (dayIndex: number, field: keyof DaySchedule, value: any) => {
    setHours((prev) => prev.map((h) => (h.day_of_week === dayIndex ? { ...h, [field]: value } : h)));
  };

  const saveHoursStep = async () => {
    if (!tenant?.id) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings/business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant.id, hours }),
      });
      if (!res.ok) {
        showToast("No se pudieron guardar los horarios", "error");
        return;
      }
      await goNext();
    } catch {
      showToast("No se pudo guardar. Revisa tu conexion.", "error");
    } finally {
      setSaving(false);
    }
  };

  const finish = async () => {
    if (!tenant?.id) return;
    setSaving(true);
    await persistStep(TOTAL_STEPS - 1, true);
    // Recarga completa para que TenantProvider vuelva a pedir /api/tenant/info y el
    // dashboard normal (que chequea tenant.onboarding_completed) deje de redirigir aca.
    window.location.href = "/dashboard";
  };

  if (tenantLoading || !initialized) return <Spinner text="Preparando tu negocio..." />;

  const atMaxProfessionals =
    typeof tenant?.max_professionals === "number" && professionals.length >= tenant.max_professionals;

  return (
    <div className="relative min-h-full overflow-hidden px-4 py-6 md:px-8 md:py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[46rem] -translate-x-1/2 rounded-full bg-brand-blue/10 blur-3xl" />
      <div className="relative mx-auto max-w-2xl">
        {/* Progreso: un punto por paso */}
        <ol className="mb-8 flex items-start" aria-label={`Paso ${step + 1} de ${TOTAL_STEPS}`}>
          {PASOS.map((nombre, i) => (
            <li key={nombre} className="relative flex flex-1 flex-col items-center gap-2" aria-current={i === step ? "step" : undefined}>
              {i > 0 && <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 transition-colors duration-500 ${i <= step ? "bg-brand-blue" : "bg-gray-200 dark:bg-white/10"}`} />}
              <span className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all duration-300 ${i < step ? "bg-brand-blue text-white" : i === step ? "bg-brand-blue text-white ring-4 ring-brand-blue/20" : "border border-gray-200 bg-white text-gray-400 dark:border-white/10 dark:bg-brand-white"}`}>
                {i < step ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`hidden text-[11px] font-semibold sm:block ${i === step ? "text-brand-dark dark:text-gray-100" : "text-brand-gray"}`}>{nombre}</span>
            </li>
          ))}
        </ol>

        <div key={step} className="animate-in fade-in slide-in-from-bottom-2 duration-300 rounded-3xl border border-gray-100 bg-white p-6 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.18)] dark:border-white/10 dark:bg-brand-white md:p-10">
          {step === 0 && (
            <div className="py-4 text-center">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-blue to-teal-400 text-white shadow-lg shadow-brand-blue/30">
                <PartyPopper className="h-9 w-9" />
              </div>
              <h1 className="text-balance text-3xl font-bold tracking-tight text-brand-dark dark:text-gray-100 md:text-4xl">Te damos la bienvenida, {tenant?.name}</h1>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-brand-gray">En pocos minutos dejas tu agenda lista para recibir reservas. Todo se puede cambiar después.</p>
              <ul className="my-8 grid grid-cols-2 gap-3 text-left md:grid-cols-4">
                {[{ I: Building2, t: "Tu negocio" }, { I: Users, t: "Tu equipo" }, { I: Scissors, t: "Servicios" }, { I: Clock, t: "Horarios" }].map(({ I, t }) => (
                  <li key={t} className="rounded-2xl bg-gray-50 p-4 dark:bg-white/5">
                    <I className="mb-2 h-5 w-5 text-brand-blue" />
                    <span className="text-xs font-semibold text-brand-dark dark:text-gray-100">{t}</span>
                  </li>
                ))}
              </ul>
              <button onClick={goNext} className={PRINCIPAL}>Comenzar <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></button>
            </div>
          )}

          {step === 1 && (
            <div>
              <Titulo icono={Building2} titulo="Datos de tu negocio" texto="Es lo que verán tus clientes al reservar." />
              <div className="space-y-5">
                <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-gray-300 p-4 transition hover:border-brand-blue hover:bg-brand-blue/5 dark:border-white/15">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Logo" className="h-16 w-16 rounded-2xl object-cover" />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue"><ImagePlus className="h-6 w-6" /></span>
                  )}
                  <span>
                    <span className="block text-sm font-semibold text-brand-dark dark:text-gray-100">{uploadingLogo ? "Subiendo..." : logoUrl ? "Cambiar logo" : "Subir logo"}</span>
                    <span className="block text-xs text-brand-gray">Opcional · JPG, PNG o WEBP</span>
                  </span>
                  <input type="file" accept="image/*" className="sr-only" onChange={uploadLogo} disabled={uploadingLogo} />
                </label>
                <Campo titulo="Nombre del negocio *">
                  <input value={businessData.name} onChange={(e) => setBusinessData((p) => ({ ...p, name: e.target.value }))} className={CAMPO} />
                </Campo>
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold text-brand-gray">Rubro</legend>
                  <div className="flex flex-wrap gap-2">
                    {BUSINESS_CATEGORIES.map((c) => {
                      const activo = businessData.business_category === c.value;
                      return (
                        <button key={c.value} type="button" aria-pressed={activo} onClick={() => setBusinessData((p) => ({ ...p, business_category: activo ? "" : c.value }))}
                          className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${activo ? "border-brand-blue bg-brand-blue text-white" : "border-gray-200 text-brand-gray hover:border-brand-blue hover:text-brand-blue dark:border-white/10"}`}>
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <Campo titulo="Dirección" icono={MapPin}>
                  <input value={businessData.address} onChange={(e) => setBusinessData((p) => ({ ...p, address: e.target.value }))} placeholder="Calle, número y comuna" className={`${CAMPO} pl-11`} />
                </Campo>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <Campo titulo="Teléfono" icono={Phone}>
                    <input type="tel" value={businessData.phone} onChange={(e) => setBusinessData((p) => ({ ...p, phone: e.target.value }))} placeholder="+56 9 1234 5678" className={`${CAMPO} pl-11`} />
                  </Campo>
                  <Campo titulo="Sitio web" icono={Globe}>
                    <input value={businessData.website} onChange={(e) => setBusinessData((p) => ({ ...p, website: e.target.value }))} placeholder="tunegocio.cl" className={`${CAMPO} pl-11`} />
                  </Campo>
                </div>
                <Campo titulo="Instagram" icono={AtSign}>
                  <input value={businessData.social_media} onChange={(e) => setBusinessData((p) => ({ ...p, social_media: e.target.value }))} placeholder="@tuinstagram" className={`${CAMPO} pl-11`} />
                </Campo>
              </div>
              <StepFooter onBack={goBack} onNext={saveBusinessStep} saving={saving} showBack={false} />
            </div>
          )}

          {step === 2 && (
            <div>
              <Titulo icono={Users} titulo="Tu equipo" texto="Agrega a quienes atienden. Puedes sumar más después desde Equipo." />
              {loadingTeam ? <SpinnerInline /> : (
                <div className="mb-5 space-y-2">
                  {professionals.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-gray-50 p-3 dark:bg-white/5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-blue/10 text-sm font-bold text-brand-blue">{p.name.charAt(0).toUpperCase()}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-brand-dark dark:text-gray-100">{p.name}</p>
                        <p className="truncate text-xs text-brand-gray">{p.email}</p>
                      </div>
                    </div>
                  ))}
                  {professionals.length === 0 && <Vacio texto="Aún no has agregado profesionales." />}
                </div>
              )}
              {atMaxProfessionals ? (
                <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs text-amber-700 dark:bg-amber-500/10">Llegaste al límite de profesionales de tu plan ({tenant?.max_professionals}). Mejora tu plan para agregar más.</p>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); if (!addingPro) addProfessional(); }} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Campo titulo="Nombre"><input value={newPro.name} onChange={(e) => setNewPro((p) => ({ ...p, name: e.target.value }))} className={CAMPO} /></Campo>
                  <Campo titulo="Email"><input type="email" value={newPro.email} onChange={(e) => setNewPro((p) => ({ ...p, email: e.target.value }))} className={CAMPO} /></Campo>
                  <button type="submit" disabled={addingPro} className={`${SECUNDARIO} md:col-span-2`}><Plus className="h-4 w-4" /> {addingPro ? "Agregando..." : "Agregar profesional"}</button>
                </form>
              )}
              <StepFooter onBack={goBack} onNext={goNext} saving={false} />
            </div>
          )}

          {step === 3 && (
            <div>
              <Titulo icono={Scissors} titulo="Tus servicios" texto="Por ejemplo: corte, barba. Puedes agregar más después desde Servicios." />
              {loadingServices ? <SpinnerInline /> : (
                <div className="mb-5 space-y-2">
                  {services.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50 px-4 py-3 dark:bg-white/5">
                      <span className="min-w-0 truncate text-sm font-semibold text-brand-dark dark:text-gray-100">{s.name}</span>
                      <span className="shrink-0 text-xs text-brand-gray">{s.duration} min · <b className="text-sm text-brand-dark dark:text-gray-100">${Number(s.price).toLocaleString("es-CL")}</b></span>
                    </div>
                  ))}
                  {services.length === 0 && <Vacio texto="Aún no has agregado servicios." />}
                </div>
              )}
              <form onSubmit={(e) => { e.preventDefault(); if (!addingService) addService(); }} className="grid grid-cols-2 gap-3">
                <div className="col-span-2"><Campo titulo="Nombre del servicio"><input value={newService.name} onChange={(e) => setNewService((p) => ({ ...p, name: e.target.value }))} className={CAMPO} /></Campo></div>
                <Campo titulo="Precio ($)"><input type="number" inputMode="numeric" value={newService.price} onChange={(e) => setNewService((p) => ({ ...p, price: e.target.value }))} className={CAMPO} /></Campo>
                <Campo titulo="Duración (min)"><input type="number" inputMode="numeric" value={newService.duration} onChange={(e) => setNewService((p) => ({ ...p, duration: e.target.value }))} className={CAMPO} /></Campo>
                <button type="submit" disabled={addingService} className={`${SECUNDARIO} col-span-2`}><Plus className="h-4 w-4" /> {addingService ? "Agregando..." : "Agregar servicio"}</button>
              </form>
              <StepFooter onBack={goBack} onNext={goNext} saving={false} />
            </div>
          )}

          {step === 4 && (
            <div>
              <Titulo icono={Clock} titulo="Horario de atención" texto="Apaga los días que no atiendes." />
              <div className="space-y-2">
                {DIAS_ORDEN.map((d) => hours.find((h) => h.day_of_week === d)!).map((day) => (
                  <div key={day.day_of_week} className={`flex min-h-[3.75rem] flex-wrap items-center gap-3 rounded-2xl px-4 py-2 transition ${day.is_closed ? "opacity-60" : "bg-gray-50 dark:bg-white/5"}`}>
                    <button type="button" role="switch" aria-checked={!day.is_closed} aria-label={`Atender el ${dayNames[day.day_of_week]}`} onClick={() => updateDay(day.day_of_week, "is_closed", !day.is_closed)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${day.is_closed ? "bg-gray-300 dark:bg-white/15" : "bg-brand-blue"}`}>
                      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${day.is_closed ? "" : "translate-x-5"}`} />
                    </button>
                    <span className="w-20 text-sm font-semibold text-brand-dark dark:text-gray-100">{dayNames[day.day_of_week]}</span>
                    {day.is_closed ? <span className="ml-auto text-xs text-brand-gray">Cerrado</span> : (
                      <div className="ml-auto flex items-center gap-2">
                        <input type="time" aria-label="Abre" value={day.open_time} onChange={(e) => updateDay(day.day_of_week, "open_time", e.target.value)} className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-blue dark:border-white/10 dark:bg-transparent" />
                        <span className="text-xs text-brand-gray">a</span>
                        <input type="time" aria-label="Cierra" value={day.close_time} onChange={(e) => updateDay(day.day_of_week, "close_time", e.target.value)} className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-blue dark:border-white/10 dark:bg-transparent" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <StepFooter onBack={goBack} onNext={saveHoursStep} saving={saving} />
            </div>
          )}

          {step === 5 && (
            <div className="py-6 text-center">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 ring-8 ring-emerald-500/10">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-brand-dark dark:text-gray-100">¡Todo listo!</h1>
              <p className="mx-auto mb-8 mt-3 max-w-md text-sm leading-relaxed text-brand-gray">Ya configuraste lo básico de {tenant?.name}. Puedes seguir ajustando en Configuración, Equipo o Servicios cuando quieras.</p>
              <button onClick={finish} disabled={saving} className={PRINCIPAL}>{saving ? "Entrando..." : "Ir a mi dashboard"} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Titulo({ icono: Icono, titulo, texto }: { icono: typeof Users; titulo: string; texto: string }) {
  return (
    <div className="mb-7 flex items-center gap-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue"><Icono className="h-6 w-6" /></span>
      <div>
        <h2 className="text-xl font-bold tracking-tight text-brand-dark dark:text-gray-100">{titulo}</h2>
        <p className="text-sm text-brand-gray">{texto}</p>
      </div>
    </div>
  );
}

function Campo({ titulo, icono: Icono, children }: { titulo: string; icono?: typeof Users; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-brand-gray">{titulo}</span>
      <span className="relative block">
        {Icono && <Icono aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />}
        {children}
      </span>
    </label>
  );
}

function Vacio({ texto }: { texto: string }) {
  return <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-brand-gray dark:border-white/10">{texto}</p>;
}

function StepFooter({
  onBack,
  onNext,
  saving,
  showBack = true,
}: {
  onBack: () => void;
  onNext: () => void;
  saving: boolean;
  showBack?: boolean;
}) {
  return (
    <div className="mt-8 flex items-center justify-between">
      {showBack ? (
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-brand-gray font-medium hover:text-brand-dark">
          <ArrowLeft className="w-4 h-4" /> Atrás
        </button>
      ) : (
        <span />
      )}
      <button
        onClick={onNext}
        disabled={saving}
        className={PRINCIPAL}
      >
        {saving ? "Guardando..." : "Continuar"} <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
