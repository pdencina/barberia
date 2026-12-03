"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useTenant } from "@/lib/tenant-context";
import { useIsNativeApp } from "@/lib/native-app";
import { useAuth } from "@/lib/auth-context";

export function TrialBanner() {
  const { tenant, daysLeft, isTrialExpired } = useTenant();
  const inApp = useIsNativeApp();
  const { role } = useAuth();
  const esAdmin = role === "admin" || role === "super_admin";
  // Se puede cerrar: queda oculto el resto del día y vuelve a aparecer mañana (sigue avisando hasta que active).
  const hoy = new Date().toISOString().slice(0, 10);
  const [cerrado, setCerrado] = useState(true);
  useEffect(() => { try { setCerrado(localStorage.getItem("rb_trial_banner_cerrado") === hoy); } catch { setCerrado(false); } }, [hoy]);
  const cerrar = () => { setCerrado(true); try { localStorage.setItem("rb_trial_banner_cerrado", hoy); } catch {} };

  if (!tenant) return null;

  // Dentro de la app (App Store / Google Play) no se muestran cobros ni botones de pago: eso se gestiona en la web.
  if (inApp) {
    if (tenant.status === "suspended") {
      return (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-center">
          <span className="text-sm text-red-700 font-medium">⛔ Esta cuenta está suspendida. Avisa al administrador de tu negocio.</span>
        </div>
      );
    }
    return null;
  }

  if (tenant.status === "past_due") {
    return (
      <div className="bg-orange-50 border-b border-orange-200 px-4 py-2.5 flex items-center justify-center gap-3">
        <span className="text-sm text-orange-700 font-medium">
          ⚠️ No pudimos procesar tu último pago. Actualiza tu medio de pago para evitar la suspensión.
        </span>
        <a href="/dashboard/configuracion/facturacion" className="px-3 py-1 bg-orange-600 text-white text-xs font-medium rounded-lg hover:bg-orange-700">
          Ver facturación
        </a>
      </div>
    );
  }

  if (tenant.status === "suspended") {
    return (
      <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 flex items-center justify-center gap-3">
        <span className="text-sm text-red-700 font-medium">
          ⛔ Tu cuenta está suspendida por falta de pago. Regulariza tu suscripción para seguir usando re-booking.
        </span>
        <a href="/dashboard/configuracion/facturacion" className="px-3 py-1 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700">
          Pagar ahora
        </a>
      </div>
    );
  }

  if (tenant.status !== "trial") return null;
  // Solo en los últimos 5 días (o ya vencida), y si no lo cerró hoy.
  if ((!isTrialExpired && daysLeft > 5) || cerrado) return null;

  // Prueba gratis: un contador sobrio y siempre visible (antes era una franja roja/naranja solo al final).
  // Botón a «Plan y facturación» de ESTE negocio (no a /suscribirse, que crea un negocio nuevo).
  const total = 5; // el círculo cuenta los últimos 5 días
  const quedan = isTrialExpired ? 0 : Math.max(0, daysLeft);
  const avance = Math.min(1, Math.max(0, (total - quedan) / total));
  return (
    <div className="border-b border-gray-100 bg-white/80 px-3 py-2 backdrop-blur dark:border-white/10 dark:bg-brand-white/80">
      <div className="mx-auto flex max-w-5xl items-center gap-3">
        <div className="relative h-9 w-9 flex-shrink-0" aria-hidden="true">
          <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" className="text-gray-100 dark:text-white/10" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={`${(1 - avance) * 97.4} 97.4`} className="text-brand-blue transition-all" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold tabular-nums text-brand-dark">{quedan}</span>
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-semibold text-brand-dark">
            {isTrialExpired ? "Tu prueba gratis terminó" : quedan === 1 ? "Queda 1 día de prueba gratis" : `Quedan ${quedan} días de prueba gratis`}
          </p>
          <p className="truncate text-[11px] text-brand-gray">{esAdmin ? "Activa ahora: 2 meses con 40% de descuento y el 3.º gratis" : "El administrador puede activar el plan"}</p>
        </div>
        {esAdmin && <a href="/dashboard/configuracion/facturacion" className="flex-shrink-0 rounded-full bg-brand-dark px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-black">
          Activar plan
        </a>}
        <button type="button" onClick={cerrar} aria-label="Cerrar aviso" className="flex-shrink-0 rounded-full p-1 text-brand-gray transition hover:bg-gray-100 hover:text-brand-dark dark:hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
