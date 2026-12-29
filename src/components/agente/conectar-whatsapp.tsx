"use client";
// Botón «Conectar WhatsApp» (Embedded Signup de Meta). No aparece mientras falten NEXT_PUBLIC_META_APP_ID y NEXT_PUBLIC_META_ES_CONFIG_ID.
import { useEffect, useRef, useState } from "react";

const APP_ID = process.env.NEXT_PUBLIC_META_APP_ID || "";
const CONFIG_ID = process.env.NEXT_PUBLIC_META_ES_CONFIG_ID || "";
const COEXISTENCIA = process.env.NEXT_PUBLIC_META_ES_COEXISTENCIA === "1"; // apagado = registro normal de siempre
const VERSION = process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v25.0";

declare global { interface Window { FB?: any; fbAsyncInit?: () => void } }

// Lo que exige Meta y lo que cambia al conectar (fuentes en docs/agente/INVESTIGACION-CONECTAR-WHATSAPP.md).
const ANTES = COEXISTENCIA ? [
  "Usa la app WhatsApp Business actualizada en el celular (no el WhatsApp normal) y tenlo a mano.",
  "Hazlo desde un computador, con el Facebook que administra tu negocio.",
  "Apaga el saludo y el mensaje de ausencia de la app: responderían dos veces.",
  "Al conectar, el agente empieza a responder de inmediato.",
  "WhatsApp Web se cierra (lo vuelves a vincular) y las listas de difusión quedan solo para leer.",
  "Abre la app al menos una vez cada 14 días o Meta la desconecta.",
  "Agrega tu tarjeta en Meta: los mensajes se cobran a tu negocio.",
] : [
  "Hazlo desde un computador, con el Facebook que administra tu negocio.",
  "Al conectar, el agente empieza a responder de inmediato.",
  "Agrega tu tarjeta en Meta: los mensajes se cobran a tu negocio.",
];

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
  const confirmar = useRef(false);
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
        else if (d.event === "CANCEL") setEstado({ ok: false, t: "No se terminó. Inténtalo de nuevo." });
      } catch { /* mensaje que no es de Meta */ }
    };
    window.addEventListener("message", oir);
    return () => window.removeEventListener("message", oir);
  }, []);

  if (!APP_ID || !CONFIG_ID) return null;

  const conectar = async () => {
    // Con coexistencia el número SIGUE en la app WhatsApp Business del celular y el agente atiende por la API a la vez.
    if (!window.confirm("Si este negocio ya tiene un número conectado, el número nuevo pasará a ser el principal y el anterior dejará de atender por el agente. ¿Seguir?")) return;
    confirmar.current = true;
    setEstado(null); setOcupado(true);
    await cargarSdk();
    window.FB.login((res: any) => {
      const code = res?.authResponse?.code;
      // El mensaje con el número llega casi junto con la respuesta: se espera un momento.
      setTimeout(async () => {
        const { phoneNumberId, wabaId } = datos.current;
        if (!code || (!phoneNumberId && !COEXISTENCIA) || !wabaId) { setOcupado(false); setEstado({ ok: false, t: "No se terminó. Inténtalo de nuevo." }); return; }
        const r = await fetch("/api/agente/conectar-whatsapp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, phoneNumberId, wabaId, reemplazar: confirmar.current }) });
        const j = await r.json().catch(() => ({}));
        setOcupado(false);
        setEstado(r.ok ? { ok: true, t: "¡Listo! WhatsApp conectado. Falta un paso: agrega tu tarjeta en Meta para que no se corten las respuestas." } : { ok: false, t: j.error || "No se pudo conectar" });
        if (r.ok) alTerminar?.();
      }, 1500);
    }, { config_id: CONFIG_ID, response_type: "code", override_default_response_type: true, extras: { setup: {}, featureType: COEXISTENCIA ? "whatsapp_business_app_onboarding" : "", sessionInfoVersion: "3" } });
  };

  return (
    <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-white dark:bg-brand-white px-4 py-3 space-y-2">
      <p className="text-sm font-semibold">Conecta tu WhatsApp</p>
      <p className="text-xs text-brand-gray">Con tu número de siempre.</p>
      <details className="text-xs text-brand-gray">
        <summary className="cursor-pointer font-semibold text-brand-blue">Antes de conectar</summary>
        <ol className="mt-1.5 list-decimal space-y-1 pl-4">
          {ANTES.map((x) => <li key={x}>{x}</li>)}
        </ol>
        <p className="mt-1.5">Deja todo listo y prueba el agente en <a href="/dashboard/whatsapp-preguntas" className="font-semibold text-brand-blue">Preguntas del agente</a>.</p>
      </details>
      <button onClick={conectar} disabled={ocupado} className="rounded-full bg-[#25D366] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">{ocupado ? "Conectando..." : "Conectar WhatsApp"}</button>
      {estado && <p className={`text-xs ${estado.ok ? "text-green-600" : "text-red-500"}`}>{estado.t}</p>}
    </div>
  );
}
