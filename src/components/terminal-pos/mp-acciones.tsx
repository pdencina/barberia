"use client";

import { useEffect, useRef, useState } from "react";

// Por cada máquina Mercado Pago: pedir el modo Punto de Venta y hacer un cobro de prueba de $100.
export function MpAcciones({ terminalId, tenantId, activarAlTiro = false }: { terminalId: string; tenantId: string; activarAlTiro?: boolean }) {
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const [activando, setActivando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [orden, setOrden] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const yaPedido = useRef(false);

  const post = async (ruta: string, cuerpo: object) => {
    const r = await fetch(`/api/settings/mercadopago/terminals/${ruta}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ terminalId, tenantId, ...cuerpo }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    return { ok: !!r?.ok, d };
  };

  const activar = async () => {
    setActivando(true);
    setAviso({ tipo: "info", texto: "Pidiéndole a Mercado Pago el modo Punto de Venta…" });
    const { ok, d } = await post("activar", {});
    setActivando(false);
    if (!ok) { setAviso({ tipo: "error", texto: d?.error || "No se pudo activar. Intenta de nuevo." }); return; }
    setAviso({ tipo: "ok", texto: "Mercado Pago activó el modo Punto de Venta. Ahora en la máquina: si ofrece «Actualizar», acéptalo; apágala, préndela y espera unos minutos. Después prueba con $100." });
    window.dispatchEvent(new Event("rb:pasos"));
  };
  // Recién registrada: se pide solo, sin que haya que apretar nada.
  useEffect(() => { if (activarAlTiro && !yaPedido.current) { yaPedido.current = true; activar(); } }, [activarAlTiro]); // eslint-disable-line react-hooks/exhaustive-deps

  const cobrar = async () => {
    setConfirmar(false); setEnviando(true); setAviso({ tipo: "info", texto: "Enviando $100 a la máquina…" });
    const { ok, d } = await post("probar", {});
    setEnviando(false);
    if (!ok) { setAviso({ tipo: "error", texto: d?.error || "No se pudo enviar el cobro." }); return; }
    setOrden(d.orderId);
    setAviso({ tipo: "info", texto: "Mira la máquina: deben aparecer $100. Pasa la tarjeta para terminar la prueba." });
  };

  useEffect(() => {
    if (!orden) return;
    let vueltas = 0;
    const t = setInterval(async () => {
      vueltas++;
      const d = await fetch(`/api/settings/mercadopago/terminals/probar?terminalId=${terminalId}&tenantId=${tenantId}&orderId=${orden}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (d?.status === "approved") { setOrden(null); setAviso({ tipo: "ok", texto: "¡Funciona! El cobro de $100 se aprobó. Tu máquina quedó lista." }); window.dispatchEvent(new Event("rb:pasos")); }
      else if (d?.status === "rejected" || d?.status === "cancelled") { setOrden(null); setAviso({ tipo: "error", texto: d.status === "rejected" ? "La tarjeta fue rechazada. La máquina responde: prueba con otra tarjeta." : "El cobro de prueba se canceló." }); }
      else if (vueltas >= 60) { setOrden(null); setAviso({ tipo: "error", texto: "No vi el pago. Si la máquina no mostró los $100, apágala, préndela y reintenta." }); }
    }, 3000);
    return () => clearInterval(t);
  }, [orden, terminalId, tenantId]);

  const cancelar = async () => {
    const { ok, d } = await post("probar", { cancelar: orden });
    if (ok) { setOrden(null); setAviso({ tipo: "info", texto: "Cobro de prueba cancelado." }); }
    else setAviso({ tipo: "error", texto: d?.error || "Cancélalo en la máquina." });
  };

  const boton = "rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50";
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={activar} disabled={activando || !!orden} className={`${boton} border border-brand-blue text-brand-blue`}>{activando ? "Activando…" : "Activar modo Punto de Venta"}</button>
        {orden ? <button type="button" onClick={cancelar} className={`${boton} border border-red-300 text-red-600`}>Cancelar cobro</button>
          : <button type="button" onClick={() => setConfirmar(true)} disabled={enviando || activando} className={`${boton} bg-brand-blue text-white`}>Cobrar $100 de prueba</button>}
      </div>
      {confirmar && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p>Es un cobro <b>real de $100</b> que llega a tu cuenta de Mercado Pago (con su comisión). No se registra como venta; puedes devolverlo desde Mercado Pago.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={cobrar} className={`${boton} bg-brand-blue text-white`}>Enviar a la máquina</button>
            <button type="button" onClick={() => setConfirmar(false)} className={`${boton} border border-gray-300 text-brand-gray`}>Volver</button>
          </div>
        </div>
      )}
      {aviso && <p role="status" className={`rounded-lg px-3 py-2 text-xs ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : aviso.tipo === "error" ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-800"}`}>{aviso.texto}</p>}
    </div>
  );
}
