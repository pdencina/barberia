"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CalendarDays, Clock, LogOut, MessageCircle, Users } from "lucide-react";
import { clearAppCache } from "@/lib/swr-cache";
import { createClient } from "@/lib/supabase/client";
import { AuthProvider } from "@/lib/auth-context";
import { ToastProvider } from "@/components/ui/toast";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { PushNotificationButton } from "@/components/push-notifications";
import { TIPOS_ASESOR, type EstadoCita, type Etapa, type Ficha, type TipoAsesor } from "@/lib/asesoria/logica";

export type ConsultaA = { id: string; tenant_id: string; topic: string; status: "abierta" | "cerrada"; advisor_id: string | null; advisor_unread: number; last_message: string | null; last_message_at: string; tenant: { name: string } | null; asesor: { display_name: string } | null; contacto: { name: string } | null };
export type CitaA = { id: string; case_id: string; tenant_id: string; advisor_id: string; starts_at: string; mode: "video" | "telefono"; phone: string | null; link: string | null; intake: Ficha & { tema?: string }; status: EstadoCita; tenant: { name: string } | null; asesor: { display_name: string } | null };
export type Seguimiento = { tenant_id: string; stage: Etapa; notes: string };
interface Datos { yo: { id: string; nombre: string; tipo: TipoAsesor; disponible: boolean }; consultas: ConsultaA[]; citas: CitaA[]; seguimiento: Seguimiento[] }

const Ctx = createContext<{ datos: Datos | null; error: string; recargar: () => Promise<void> }>({ datos: null, error: "", recargar: async () => {} });
export const usePortal = () => useContext(Ctx);

const NAV = [
  { href: "/asesor", texto: "Consultas", Icon: MessageCircle },
  { href: "/asesor/agenda", texto: "Agenda", Icon: CalendarDays },
  { href: "/asesor/clientes", texto: "Clientes", Icon: Users },
  { href: "/asesor/horario", texto: "Mi horario", Icon: Clock },
];

function useSalir() {
  const router = useRouter();
  return async () => { clearAppCache(); await createClient().auth.signOut(); router.push("/login"); router.refresh(); };
}

export function SinAcceso() {
  const salir = useSalir();
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-light p-4"><div className="max-w-sm rounded-2xl border border-gray-100 bg-white p-6 text-center">
      <h1 className="text-lg font-bold text-brand-dark">Tu acceso está desactivado</h1><p className="mt-1 text-sm text-brand-gray">Escribe a re-booking si crees que es un error.</p>
      <button type="button" onClick={salir} className="mt-4 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-brand-dark">Salir</button>
    </div></div>
  );
}

// Portal del consultor. Se actualiza cada 10 s mientras está a la vista; eso mismo lo mantiene "en línea" para los negocios.
export function PortalAsesor({ userId, nombre, children }: { userId: string; nombre: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const salir = useSalir();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");

  const recargar = useCallback(async () => {
    try {
      const r = await fetch("/api/asesor", { cache: "no-store" });
      if (r.status === 401 || r.status === 403) { window.location.reload(); return; }   // la sesión venció o se desactivó el acceso
      const d = await r.json();
      if (r.ok) { setDatos(d); setError(""); } else setError(d.error || "No se pudo cargar.");
    } catch { setError("Sin conexión. Reintentando..."); }
  }, []);
  useEffect(() => {
    recargar();
    // En segundo plano pregunta más lento, pero sigue: así el consultor aparece en línea y ve el número de pendientes en la pestaña.
    let n = 0;
    const t = setInterval(() => { n++; if (document.visibilityState === "visible" || n % 4 === 0) recargar(); }, 10_000);
    return () => clearInterval(t);
  }, [recargar]);

  const sinLeer = (datos?.consultas || []).reduce((s, c) => s + c.advisor_unread, 0);
  useEffect(() => { document.title = `${sinLeer ? `(${sinLeer}) ` : ""}Asesoría · re-booking`; }, [sinLeer, pathname]);

  const disponible = async () => {
    if (!datos) return;
    await fetch("/api/asesor/perfil", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ disponible: !datos.yo.disponible }) }).catch(() => null);
    recargar();
  };
  const activo = (h: string) => (h === "/asesor" ? pathname === h : pathname.startsWith(h));
  const interruptor = (
    <button type="button" role="switch" aria-checked={!!datos?.yo.disponible} disabled={!datos} onClick={disponible} className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-brand-dark">
      <span className={`h-2 w-2 rounded-full ${datos?.yo.disponible ? "bg-emerald-500" : "bg-gray-300"}`} />{datos?.yo.disponible ? "Disponible" : "Ausente"}
    </button>
  );
  const punto = (h: string) => h === "/asesor" && sinLeer > 0 && <span className="min-w-[20px] rounded-full bg-brand-blue px-1.5 text-center text-xs font-bold text-white">{sinLeer}</span>;

  return (
    <AuthProvider serverRole="client" serverUserId={userId} serverName={nombre}>
      <ToastProvider><ConfirmProvider><Ctx.Provider value={{ datos, error, recargar }}>
        <div className="min-h-[100dvh] bg-brand-light lg:flex">
          <aside className="sticky top-0 hidden h-screen w-60 flex-shrink-0 flex-col border-r border-gray-100 bg-white lg:flex">
            <div className="px-5 pb-2 pt-5"><img src="/logo-horizontal.png" alt="re-booking" className="h-7 w-auto" /><p className="mt-2 text-sm font-semibold text-brand-dark">Portal de asesoría</p></div>
            <nav className="flex-1 space-y-0.5 px-3 py-3">
              {NAV.map(({ href, texto, Icon }) => (
                <Link key={href} href={href} aria-current={activo(href) ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${activo(href) ? "bg-brand-dark/[0.06] font-semibold text-brand-dark" : "font-medium text-brand-dark/70 hover:bg-brand-dark/[0.04]"}`}>
                  <Icon className={`h-4 w-4 ${activo(href) ? "text-brand-blue" : "text-brand-gray"}`} strokeWidth={1.75} /><span className="flex-1">{texto}</span>{punto(href)}
                </Link>
              ))}
            </nav>
            <div className="space-y-3 border-t border-gray-100 p-4">
              <PushNotificationButton />
              {interruptor}
              <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-brand-dark">{nombre}</p>{datos && <p className="text-xs text-brand-gray">{TIPOS_ASESOR[datos.yo.tipo]}</p>}</div>
                <button type="button" onClick={salir} aria-label="Salir" title="Salir" className="p-2 text-brand-gray hover:text-red-500"><LogOut className="h-4 w-4" /></button></div>
            </div>
          </aside>
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-gray-100 bg-white px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] lg:hidden">
            <img src="/logo-horizontal.png" alt="re-booking" className="h-6 w-auto" /><span className="flex-1" />{interruptor}
            <button type="button" onClick={salir} aria-label="Salir" className="p-2 text-brand-gray"><LogOut className="h-5 w-5" /></button>
          </header>
          <main className="min-w-0 flex-1 px-3 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] pt-4 md:px-6 lg:px-8 lg:pb-8 lg:pt-8">
            {error && <p role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}
            {datos ? children : !error && <p className="text-sm text-brand-gray">Cargando...</p>}
          </main>
          <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-gray-100 bg-white pb-[env(safe-area-inset-bottom,0px)] lg:hidden">
            {NAV.map(({ href, texto, Icon }) => (
              <Link key={href} href={href} aria-current={activo(href) ? "page" : undefined} className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${activo(href) ? "text-brand-blue" : "text-brand-gray"}`}><Icon className="h-5 w-5" strokeWidth={1.75} />{texto}<span className="absolute right-3 top-1">{punto(href)}</span></Link>
            ))}
          </nav>
        </div>
      </Ctx.Provider></ConfirmProvider></ToastProvider>
    </AuthProvider>
  );
}
