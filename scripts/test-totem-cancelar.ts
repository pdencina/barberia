// Prueba sin red: cómo se cancela un cobro en la máquina. Uso: npx tsx scripts/test-totem-cancelar.ts
import { cerrarCobro } from "../src/lib/totem-terminal";

const term: any = { proveedor: "mercadopago", device: "D", token: "T" };
let fallas = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fallas++; };
const resp = (status: number, body: any) => ({ ok: status < 300, status, json: async () => body }) as any;

// `estados`: lo que responde cada consulta de la orden (la última se repite).
function simular(cancel: [number, any], estados: string[]) {
  const vistas: any[] = []; let i = 0;
  (globalThis as any).fetch = async (url: string, o: any = {}) => {
    if (url.endsWith("/cancel")) { vistas.push(o.headers); return o.headers["X-Idempotency-Key"] ? resp(cancel[0], cancel[1]) : resp(400, { message: "Missing HTTP header: X-Idempotency-Key." }); }
    const e = estados[Math.min(i++, estados.length - 1)];
    return resp(200, e === "paid" ? { status: "processed", transactions: { payments: [{ status: "processed", amount: "1000", paid_amount: "1000" }] } } : { status: e });
  };
  return vistas;
}

(async () => {
  let v = simular([200, {}], ["created"]);
  ok((await cerrarCobro(term, "O1")).resultado === "cancelado", "orden sin llegar a la máquina: queda cancelada");
  ok(!!v[0]["X-Idempotency-Key"] && v[0]["x-allow-cancelable-status"] === "at_terminal", "manda las dos cabeceras");
  simular([202, {}], ["at_terminal", "at_terminal", "canceled", "cancelled"]);
  ok((await cerrarCobro(term, "O2")).resultado === "cancelado", "en la máquina (202): espera la confirmación y queda cancelada");
  simular([202, {}], ["at_terminal"]);
  ok((await cerrarCobro(term, "O3")).resultado === "activo", "202 sin confirmación: NO se da por cancelada");
  simular([202, {}], ["at_terminal", "at_terminal", "paid"]);
  ok((await cerrarCobro(term, "O4")).resultado === "pagado", "pagó mientras se cancelaba: queda pagada");
  simular([409, { errors: [{ code: "cannot_cancel_order", message: "Order cannot be canceled" }] }], ["at_terminal"]);
  ok((await cerrarCobro(term, "O5")).resultado === "activo", "«no se puede cancelar»: sigue activa");
  simular([409, { errors: [{ code: "order_already_canceled", message: "" }] }], ["at_terminal"]);
  ok((await cerrarCobro(term, "O6")).resultado === "cancelado", "ya estaba cancelada: la fila está limpia");
  console.log(fallas ? `${fallas} fallas` : "Todo bien"); process.exit(fallas ? 1 : 0);
})();
