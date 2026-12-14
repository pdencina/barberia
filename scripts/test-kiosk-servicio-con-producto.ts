// Prueba: pagar un servicio junto con un producto cosmético agregado en el tótem (una sola venta, stock rebajado). Base de PRUEBAS; limpia lo que crea.
//   npx tsx scripts/test-kiosk-servicio-con-producto.ts <tenantId>
import "./_solo-con-base";
import { armarItemsProductos } from "../src/lib/totem-producto";
import { confirmarPagoTotem } from "../src/lib/totem-pago";

const [tenantId] = process.argv.slice(2);
const { createAdminSupabase } = require("../src/lib/supabase/server");
const sb = createAdminSupabase();
let fallas = 0;
const ok = (c: boolean, m: string) => { console.log((c ? "OK    " : "FALLA ") + m); if (!c) fallas++; };

(async () => {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
  const { data: barber } = await sb.from("profiles").select("id").eq("tenant_id", tenantId).eq("role", "barber").limit(1).single();
  const { data: svc } = await sb.from("services").select("id").eq("tenant_id", tenantId).limit(1).single();
  const { data: cli } = await sb.from("clients").insert({ name: "Cliente Servicio y Producto", phone: "+56911116060", tenant_id: tenantId }).select("id").single();
  const { data: cosm } = await sb.from("products").insert({ tenant_id: tenantId, name: "Cera Prueba", price: 6000, stock: 4, active: true, product_type: "sale", category: "Cosméticos" }).select("id").single();
  const { data: beb } = await sb.from("products").insert({ tenant_id: tenantId, name: "Bebida Prueba", price: 1500, stock: 4, active: true, product_type: "sale", category: "Bebidas" }).select("id").single();
  const { data: otro } = await sb.from("products").insert({ tenant_id: tenantId, name: "Peine Prueba", price: 1000, stock: 4, active: true, product_type: "sale", category: "curso barber" }).select("id").single();
  const { data: ap } = await sb.from("appointments").insert({ client_id: cli.id, barber_id: barber.id, date: hoy, start_time: `${hoy}T22:00:00Z`, end_time: `${hoy}T22:30:00Z`, status: "scheduled", tenant_id: tenantId }).select("id").single();
  await sb.from("appointment_services").insert({ appointment_id: ap.id, service_id: svc.id, price: 10000 });
  let kpId: string | null = null;
  try {
    const bad = await armarItemsProductos(sb, tenantId, [{ id: otro.id, cantidad: 1 }], true);
    ok(!bad.ok, "al servicio se le suman cosméticos y consumibles; otro tipo de producto se rechaza");
    const buena = await armarItemsProductos(sb, tenantId, [{ id: cosm.id, cantidad: 2 }], true);
    ok(buena.ok && buena.total === 12000, "cosmético: total con el precio del servidor ($12.000 por 2)");
    if (!buena.ok) throw new Error("sin carrito");

    const { data: kp } = await sb.from("kiosk_payments").insert({ tenant_id: tenantId, appointment_id: ap.id, items: buena.items, amount: 22000, method: "terminal", provider: "mercadopago" }).select("id").single();
    kpId = kp.id;
    await sb.from("tenants").update({ kiosk_auto_sale: true }).eq("id", tenantId);
    await confirmarPagoTotem(sb, { id: kp.id, tenant_id: tenantId, appointment_id: ap.id }, 22000, "ref-svc-prod", "con tarjeta en la máquina", "debit_card");
    const { data: fila } = await sb.from("kiosk_payments").select("transaction_id").eq("id", kp.id).single();
    const { data: tx } = await sb.from("transactions").select("total, subtotal, discount, barber_id").eq("id", fila.transaction_id).single();
    const { data: items } = await sb.from("transaction_items").select("service_id, product_id, quantity, total").eq("transaction_id", fila.transaction_id);
    ok(Number(tx.total) === 22000 && Number(tx.subtotal) === 22000 && Number(tx.discount) === 0 && tx.barber_id === barber.id, "una sola venta de $22.000 a nombre del profesional, sin descuento");
    ok(items.length === 2 && items.some((i: any) => i.service_id) && items.some((i: any) => i.product_id === cosm.id && Number(i.quantity) === 2), "la venta trae el servicio y el producto (cantidad 2)");
    const { data: pr } = await sb.from("products").select("stock").eq("id", cosm.id).single();
    ok(Number(pr.stock) === 2, `stock del producto rebajado de 4 a 2 (queda ${pr.stock})`);

    // Bebida como «algo extra»: venta aparte del estudio; si la plata entró al profesional que arrienda, queda en su libro.
    const { data: antesPro } = await sb.from("profiles").select("work_mode, rental_cash_to_barber").eq("id", barber.id).single();
    for (const caso of [{ modo: "rental", efectivo: true, debe: true }, { modo: "commission", efectivo: true, debe: false }]) {
      await sb.from("profiles").update({ work_mode: caso.modo, rental_cash_to_barber: true }).eq("id", barber.id);
      const carro = await armarItemsProductos(sb, tenantId, [{ id: beb.id, cantidad: 1 }], true);
      const { data: ap2 } = await sb.from("appointments").insert({ client_id: cli.id, barber_id: barber.id, date: hoy, start_time: `${hoy}T23:00:00Z`, end_time: `${hoy}T23:30:00Z`, status: "scheduled", tenant_id: tenantId }).select("id").single();
      await sb.from("appointment_services").insert({ appointment_id: ap2.id, service_id: svc.id, price: 10000 });
      const { data: kp2 } = await sb.from("kiosk_payments").insert({ tenant_id: tenantId, appointment_id: ap2.id, items: (carro as any).items, amount: 11500, method: "cash" }).select("id").single();
      await confirmarPagoTotem(sb, { id: kp2.id, tenant_id: tenantId, appointment_id: ap2.id }, 11500, "ref-extra", "en efectivo", "cash");
      const { data: txs } = await sb.from("transactions").select("id, total, barber_id, notes").eq("client_id", cli.id).eq("payment_method", "cash");
      const svcTx = txs.find((x: any) => x.barber_id === barber.id), bebTx = txs.find((x: any) => !x.barber_id);
      ok(txs.length === 2 && Number(svcTx?.total) === 10000 && Number(bebTx?.total) === 1500, `${caso.modo}: servicio $10.000 del profesional y bebida $1.500 del estudio`);
      const { data: libro } = await sb.from("professional_ledger").select("id, amount, effect, kind").eq("tenant_id", tenantId).eq("barber_id", barber.id).eq("created_by_name", "Tótem");
      ok(caso.debe ? libro.length === 1 && Number(libro[0].amount) === 1500 && libro[0].effect === -1 && libro[0].kind === "consumable" && !!bebTx?.notes : libro.length === 0 && !bebTx?.notes,
        caso.debe ? "arrienda y se quedó el efectivo: le anota $1.500 en su libro y la caja no lo espera" : "a comisión: no debe nada");
      for (const l of libro) await sb.from("professional_ledger").delete().eq("id", l.id);
      await sb.from("kiosk_payments").delete().eq("id", kp2.id);
      for (const x of txs) { await sb.from("loyalty_points").delete().eq("transaction_id", x.id); await sb.from("transaction_items").delete().eq("transaction_id", x.id); await sb.from("transactions").delete().eq("id", x.id); }
      await sb.from("appointment_services").delete().eq("appointment_id", ap2.id);
      await sb.from("appointments").delete().eq("id", ap2.id);
    }
    await sb.from("profiles").update(antesPro).eq("id", barber.id);
  } finally {
    if (kpId) {
      const { data } = await sb.from("kiosk_payments").select("transaction_id").eq("id", kpId).single();
      await sb.from("kiosk_payments").delete().eq("id", kpId);
      if (data?.transaction_id) {
        await sb.from("loyalty_points").delete().eq("transaction_id", data.transaction_id);
        await sb.from("transaction_items").delete().eq("transaction_id", data.transaction_id);
        await sb.from("transactions").delete().eq("id", data.transaction_id);
      }
    }
    await sb.from("inventory_movements").delete().in("product_id", [cosm.id, beb.id, otro.id]);
    await sb.from("products").delete().in("id", [cosm.id, beb.id, otro.id]);
    await sb.from("appointment_services").delete().eq("appointment_id", ap.id);
    await sb.from("appointments").delete().eq("id", ap.id);
    await sb.from("clients").delete().eq("id", cli.id);
  }
  console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo OK"); process.exit(fallas ? 1 : 0);
})();
