// Cierre mensual que cuadra (caso LOOKY Estudio, octubre 2026). Uso: npx tsx scripts/test-cierre-calculo.ts
import assert from "node:assert/strict";
import { repartirVentas, cuadra, profesionalUnico, atiendeClientes, ingresosPorModo, type VentaCierre } from "../src/lib/cierre-calculo";
let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log("OK  " + n); } catch (e: any) { fails++; console.log("MAL " + n + ": " + e.message); } };
const S = (description: string, total: number, quantity = 1) => ({ description, total, quantity, tipo: "servicio" as const });
const P = (description: string, total: number, quantity = 1) => ({ description, total, quantity, tipo: "producto" as const });

t("un descuento se resta del servicio cobrado (correctivo de $31.000 cobrado en $20.000)", () => {
  const r = repartirVentas([{ id: "1", total: 20000, lineas: [S("Correctivo", 31000)] }]);
  assert.equal(r.servicios[0].lista, 31000); assert.equal(r.servicios[0].cobrado, 20000); assert.equal(r.servicios[0].descuentos, 11000);
  assert.equal(r.descuentos, 11000); assert.equal(cuadra(r).ok, true);
});
t("la cantidad no cambia y el total por servicio suma lo cobrado", () => {
  const ventas: VentaCierre[] = [
    { id: "a", total: 31000, lineas: [S("Correctivo", 31000)] },
    { id: "b", total: 28000, lineas: [S("Correctivo", 31000)] },   // descuento 3.000
    { id: "c", total: 36000, lineas: [S("Correctivo", 31000), P("Diseño uña", 5000, 10)] },
  ];
  const r = repartirVentas(ventas);
  assert.equal(r.servicios[0].cantidad, 3); assert.equal(r.productos[0].cantidad, 10);
  assert.equal(r.serviciosCobrado + r.productosCobrado, 95000); assert.equal(r.totalVentas, 95000); assert.equal(cuadra(r).ok, true);
});
t("venta anotada a mano donde el servicio ya incluye el diseño: no se cuenta dos veces", () => {
  // servicio $36.000 + producto $5.000 pero se cobró $36.000
  const r = repartirVentas([{ id: "x", total: 36000, lineas: [P("Diseño uña", 5000, 10), S("Correctivo", 36000)] }]);
  assert.equal(r.serviciosCobrado + r.productosCobrado, 36000);
  assert.equal(r.ventasAjustadas.length, 1); assert.equal(r.ventasAjustadas[0].diferencia, 5000);
  assert.equal(cuadra(r).ok, true);
});
t("venta sin líneas o con líneas que no explican todo: la diferencia queda 'sin detalle' y cuadra", () => {
  const r = repartirVentas([{ id: "m", total: 12000, lineas: [] }, { id: "n", total: 30000, lineas: [S("Corte", 25000)] }]);
  assert.equal(r.sinDetalle, 17000); assert.equal(r.serviciosCobrado, 25000); assert.equal(r.totalVentas, 42000); assert.equal(cuadra(r).ok, true);
  assert.equal(r.servicios[0].cobrado, 25000); // no se infla
});
t("ordena por lo cobrado y resume el caso de Saray (suma lista − descuentos + productos = total)", () => {
  const r = repartirVentas([
    { id: "1", total: 20000, lineas: [S("Correctivo", 31000)] },
    { id: "2", total: 35000, lineas: [S("Extensión", 35000)] },
    { id: "3", total: 12000, lineas: [P("Puluk", 12000)] },
  ]);
  assert.equal(r.servicios[0].nombre, "Extensión");
  assert.equal(r.serviciosLista - r.descuentos + r.productosLista, r.totalVentas + 0); // 66.000 - 11.000 + 12.000 = 67.000
  assert.equal(r.totalVentas, 67000);
});
t("profesional único: una sola persona atiende (también una administradora que atiende)", () => {
  assert.equal(profesionalUnico([{ id: "s", role: "admin", active: true, also_attends_clients: true }]), "s");
  assert.equal(profesionalUnico([{ id: "s", role: "admin", active: true, also_attends_clients: true }, { id: "r", role: "receptionist", active: true }]), "s");
  assert.equal(profesionalUnico([{ id: "a", role: "barber", active: true }, { id: "b", role: "barber", active: true }]), null);
  assert.equal(profesionalUnico([{ id: "a", role: "admin", active: true, also_attends_clients: false }]), null);
  assert.equal(profesionalUnico([{ id: "a", role: "barber", active: true }, { id: "b", role: "barber", active: false }]), "a");
  assert.equal(atiendeClientes({ id: "x", role: "receptionist", active: true }), false);
});
t("abono: la venta de noviembre no muestra el abono como descuento (reservó 30 oct con $10.000, se atiende el 5 nov, servicio $30.000)", () => {
  // En noviembre solo se cobran $20.000; los $10.000 ya entraron como abono en octubre.
  const r = repartirVentas([{ id: "n", total: 20000, abono: 10000, lineas: [S("Corte + barba", 30000)] }]);
  assert.equal(r.serviciosLista, 30000); assert.equal(r.descuentos, 0); assert.equal(r.serviciosCobrado, 30000);
  assert.equal(r.totalVentas, 20000); assert.equal(r.abonosAplicados, 10000); assert.equal(cuadra(r).ok, true);
});
t("abono + descuento real: solo el descuento aparece como descuento", () => {
  const r = repartirVentas([{ id: "n", total: 15000, abono: 10000, lineas: [S("Corte", 30000)] }]); // $5.000 de descuento real
  assert.equal(r.descuentos, 5000); assert.equal(r.serviciosCobrado, 25000); assert.equal(r.abonosAplicados, 10000); assert.equal(cuadra(r).ok, true);
});
t("sin abono todo sigue igual (abonosAplicados = 0)", () => {
  const r = repartirVentas([{ id: "a", total: 12000, lineas: [S("Corte", 12000)] }]);
  assert.equal(r.abonosAplicados, 0); assert.equal(r.descuentos, 0); assert.equal(cuadra(r).ok, true);
});
t("un solo profesional: la venta sin profesional no se cuenta dos veces en Comisión (caso Looky nov 2026)", () => {
  // Saray: $748.500 con su nombre + $21.000 sin profesional (atribuidos a ella al ser la única) + $270.500 de abonos con ella... aquí solo ventas.
  const barberMap = { saray: { total: 748500 + 21000 } };
  const r = ingresosPorModo(barberMap, () => "commission", { sinProfesional: 21000, abonosSinProfesional: 0, unico: true });
  assert.equal(r.comision, 769500); assert.equal(r.arriendo, 0);
});
t("con equipo: lo sin profesional suma una sola vez y todo suma el total", () => {
  const barberMap = { a: { total: 100000 }, b: { total: 50000 } };
  const r = ingresosPorModo(barberMap, (id: string) => (id === "b" ? "rental" : "commission"), { sinProfesional: 3000, abonosSinProfesional: 2000, unico: false });
  assert.equal(r.comision, 105000); assert.equal(r.arriendo, 50000); assert.equal(r.comision + r.arriendo, 155000);
});
process.exit(fails ? 1 : 0);
