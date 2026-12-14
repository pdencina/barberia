// Medición de las visitas a la página de reservas (migración 206), de campaña o no. No corre si la persona rechazó las
// cookies, en el tótem ni en las vistas previas. Anónima. Nunca bloquea ni rompe la página.
const VISIT_KEY = "rb_bk_visit";
const CONSENT_KEY = "rb_meta_consent";
const MAX_EVENTOS = 150;

type Ctx = { tenant: string; visit: string; campaign: string; campaignId: string; medium: string };
let ctx: Ctx | null = null;
let enviados = 0;
let inicio = 0;
let activoMs = 0;
let ultimoVisible = 0;

function enviar(payload: Record<string, unknown>) {
  if (!ctx || enviados >= MAX_EVENTOS) return;
  enviados++;
  try {
    const body = JSON.stringify({ ...ctx, ...payload });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/public/booking-event", new Blob([body], { type: "application/json" }));
    else fetch("/api/public/booking-event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {}
}

export function iniciarMedicion(tenant: string, attr: Record<string, string> | null, variante?: string | null) {
  try {
    if (ctx || !tenant) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("kiosko") || q.get("vista_diseno") || q.get("vista_tema")) return;
    if (window.localStorage.getItem(CONSENT_KEY) === "denied") return;
    let visit = window.sessionStorage.getItem(VISIT_KEY) || "";
    const nueva = !/^[a-f0-9]{16,40}$/.test(visit);
    if (nueva) {
      visit = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
      window.sessionStorage.setItem(VISIT_KEY, visit);
    }
    ctx = { tenant, visit, campaign: attr?.utm_campaign || "", campaignId: attr?.utm_id || "", medium: attr?.utm_medium || (attr?.fbclid ? "social" : attr?.utm_source ? "enlace" : "directo") };
    if (nueva) enviar({ type: "view", label: variante || undefined });
    inicio = Date.now(); ultimoVisible = inicio;
    // Clics en botones y enlaces: se guarda solo el texto del botón (nunca lo escrito en campos).
    document.addEventListener("click", (ev) => {
      const el = (ev.target as HTMLElement | null)?.closest?.("button, a, [role=button]") as HTMLElement | null;
      if (!el) return;
      const texto = (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 50);
      if (texto) enviar({ type: "click", label: texto });
    }, true);
    // Tiempo en la página (solo mientras está a la vista): se manda al ocultar o salir.
    const cerrar = () => {
      if (ultimoVisible) { activoMs += Date.now() - ultimoVisible; ultimoVisible = 0; }
      const seg = Math.round(activoMs / 1000);
      if (seg > 0) { enviar({ type: "time", value: seg }); activoMs = 0; }
    };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") cerrar(); else ultimoVisible = Date.now(); });
    window.addEventListener("pagehide", cerrar);
  } catch {}
}

export function pasoReserva(step: string) { if (ctx) enviar({ type: "step", label: step }); }
