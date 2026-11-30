// npx tsx scripts/test-categorias-gasto.ts
import assert from "node:assert/strict";
import { categoriaPara, reconocerCategorias } from "../src/lib/oti/personal";

const casos: Array<[string, string]> = [
  ["Congreso arm", "Educación"], ["Correos para re-booking", "Herramientas y trabajo"], ["Cuota del auto", "Transporte"],
  ["Dhl impuesto en gastos personales", "Impuestos y trámites"], ["Gastos médicos de Martin", "Salud"], ["Monitores y pantallas en re booking", "Herramientas y trabajo"],
  ["Supabase", "Herramientas y trabajo"], ["También ahí mismo para los pedestales de los monitores de re-booking", "Herramientas y trabajo"], ["Vercel", "Herramientas y trabajo"],
  ["Cumpleaños de mi hijo", "Familia"], ["Créditos (pago crédito Mercado Pago)", "Deudas y créditos"], ["Diezmo octubre", "Regalos y donaciones"],
  ["Regalo Wilson", "Regalos y donaciones"], ["Comida gatos", "Mascotas"], ["Deuda colegio", "Educación"], ["Bencina", "Transporte"],
  ["Pan de casa", "Comida"], ["Día en helado", "Comida"], ["Gimnasio (Smart Fit)", "Salud"], ["Uber eats", "Comida"], ["Cuenta de la luz", "Hogar y cuentas"],
  ["Máquina de cortar el pelo", "Herramientas y trabajo"], ["Zapatillas", "Ropa"], ["Cine", "Ocio"], ["Pérdidas (sin identificar)", "Otros"],
];
for (const [d, c] of casos) assert.equal(categoriaPara(d, "gasto"), c, d);

const r = reconocerCategorias(
  [{ kind: "expense", description: "Don Pepe", category: "Otros" }, { kind: "expense", description: "Pan", category: "Ocio" }, { kind: "income", description: "Pan", category: "Otros" }],
  [{ description: "don pepe", category: "Comida" }],
);
assert.deepEqual(r.map((x) => x.category), ["Comida", "Ocio", "Otros"]);
console.log("OK categorías de gasto");
