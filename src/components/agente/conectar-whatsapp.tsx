"use client";
// Botón «Conectar WhatsApp» (Embedded Signup de Meta). No aparece mientras falten NEXT_PUBLIC_META_APP_ID y NEXT_PUBLIC_META_ES_CONFIG_ID.
import { useEffect, useRef, useState } from "react";

const APP_ID = process.env.NEXT_PUBLIC_META_APP_ID || "";
const CONFIG_ID = process.env.NEXT_PUBLIC_META_ES_CONFIG_ID || "";
const VERSION = process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v25.0";

declare global { interface Window { FB?: any; fbAsyncInit?: () => void } }

function cargarSdk(): Promise<void> {
  return new Promise((ok) => {
    if (window.FB) return ok();
    window.fbAsyncInit = () => { window.FB.init({ appId: APP_ID, autoLogAppEvents: true, xfbml: false, version: VERSION }); ok(); };
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/es_LA/sdk.js"; s.async = true; s.defer = true; s.crossOrigin = "anonymous";
    document.body.appendChild(s);
  });
}

export default function ConectarWhatsapp({ alTerminar }: { alTerminar?: () => void }) {
  const datos = useRef<{ phoneNumberId?: string; wabaId?: string }>({});
  const [estado, setEstado] = useState<{ ok: boolean; t: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!APP_ID || !CONFIG_ID) return;
    // Meta avisa por mensaje qué número y qué cuenta eligió el negocio. Solo se aceptan mensajes de facebook.com.
    const oir = (e: MessageEvent) => {
      if (!/^https:\/\/([a-z0-9-]+\.)?facebook\.com$/.test(e.origin)) return;
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (d?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (d.event === "FINISH" || d.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") datos.current = { phoneNumberId: d.data?.phone_number_id, wabaId: d.data?.waba_id };
        else if (d.event === "CANCEL") setEstado({ ok: false, t: "Se cerró la ventana de Meta antes de terminar." });
      } catch { /* mensaje que no es de Meta */ }
    };
    window.addEventListener("message", oir);
    return () => window.removeEventListener("message", oir);
  }, []);

  if (!APP_ID || !CONFIG_ID) return null;

  const conectar = async () => {
    setEstado(null); setOcupado(true);
    await cargarSdk();
    window.FB.login((res: any) => {
      const code = res?.authResponse?.code;
      // El mensaje con el número llega casi junto con la respuesta: se espera un momento.
      setTimeout(async () => {
        const { phoneNumberId, wabaId } = datos.current;
        if (!code || !phoneNumberId || !wabaId) { setOcupado(false); setEstado({ ok: false, t: "No se terminó la conexión. Vuelve a intentarlo." }); return; }
        const r = await fetch("/api/agente/conectar-whatsapp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, phoneNumberId, wabaId }) });
        const j = await r.json().catch(() => ({}));
        setOcupado(false);
        setEstado(r.ok ? { ok: true, t: "¡Listo! Tu WhatsApp quedó conectado al agente." } : { ok: false, t: j.error || "No se pudo conectar" });
        if (r.ok) alTerminar?.();
      }, 1500);
    }, { config_id: CONFIG_ID, response_type: "code", override_default_response_type: true, extras: { setup: {}, featureType: "", sessionInfoVersion: "3" } });
  };

  return (
    <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-white dark:bg-brand-white px-4 py-3 space-y-2">
      <p className="text-sm font-semibold">Conecta tu WhatsApp</p>
      <p className="text-xs text-brand-gray">Usa tu número de siempre. Se abre una ventana de Meta: entras con tu Facebook, eliges tu número y escribes el código que te llega. Los mensajes de Meta se cobran a tu propia cuenta.</p>
      <button onClick={conectar} disabled={ocupado} className="rounded-full bg-[#25D366] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">{ocupado ? "Conectando..." : "Conectar WhatsApp"}</button>
      {estado && <p className={`text-xs ${estado.ok ? "text-green-600" : "text-red-500"}`}>{estado.t}</p>}
    </div>
  );
}
