import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { ProMonth } from "@/lib/ledger";
import type { ProSalesDetail } from "@/lib/pro-sales-detail";
import { logoEsClaro } from "@/lib/logo-claro";
import { etiquetaTramo } from "@/lib/commission-rates";

// Recibo en PDF por profesional y mes (Arriendo o Comision). Diseño sobrio: lo que suma va en negro, lo que
// descuenta va con signo menos y en rojo. Es un documento de apoyo del negocio: no reemplaza una liquidacion de sueldo ni una boleta.

const RED = rgb(0.72, 0.18, 0.18);
const DARK = rgb(0.07, 0.08, 0.1);
const GRAY = rgb(0.47, 0.49, 0.53);
const LINE = rgb(0.9, 0.91, 0.92);
const SOFT = rgb(0.965, 0.968, 0.973);
const FIRMAS = 66; // alto que ocupan las firmas

// Helvetica (WinAnsi) no dibuja cualquier caracter: se cambian los que no existen para que nunca falle.
const safe = (s: string) =>
  String(s ?? "").replace(/[−–—]/g, "-").replace(/×/g, "x").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

const clp = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-CL")}`;

export async function buildReceiptPdf(o: {
  businessName: string;
  logo?: Uint8Array | null;
  pro: ProMonth;
  monthLabel: string; // "Septiembre 2026"
  issuedAt?: Date;
  sales?: ProSalesDetail | null; // detalle de todas las ventas del mes
}): Promise<Uint8Array> {
  const { pro } = o;
  const rental = pro.mode === "rental";
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let logoImg: PDFImage | null = null;
  if (o.logo && o.logo.length > 8) {
    try {
      const png = o.logo[0] === 0x89 && o.logo[1] === 0x50;
      const jpg = o.logo[0] === 0xff && o.logo[1] === 0xd8;
      if (png) logoImg = await pdf.embedPng(o.logo);
      else if (jpg) logoImg = await pdf.embedJpg(o.logo);
    } catch { logoImg = null; }
  }

  const W = 595.28, H = 841.89, M = 44, R = W - M, PIE = M + 6;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const text = (t: string, x: number, yy: number, size: number, f: PDFFont = font, color = DARK) =>
    page.drawText(safe(t), { x, y: yy, size, font: f, color });
  const textRight = (t: string, xr: number, yy: number, size: number, f: PDFFont = font, color = DARK) =>
    page.drawText(safe(t), { x: xr - f.widthOfTextAtSize(safe(t), size), y: yy, size, font: f, color });
  const rule = (yy: number, color = LINE, thickness = 0.5) => page.drawLine({ start: { x: M, y: yy }, end: { x: R, y: yy }, thickness, color });
  // Acorta un texto que no cabe en su columna.
  const fit = (t: string, width: number, size: number) => {
    let v = safe(t);
    if (font.widthOfTextAtSize(v, size) <= width) return v;
    while (v.length > 1 && font.widthOfTextAtSize(`${v}...`, size) > width) v = v.slice(0, -1);
    return `${v}...`;
  };

  // Encabezado en una sola franja: logo, negocio, tipo de recibo y mes.
  let textX = M;
  if (logoImg) {
    const margen = o.logo && logoEsClaro(o.logo) ? 5 : 0; // logo claro: va sobre un cuadro oscuro
    const maxH = 30 - margen * 2, scale = Math.min(maxH / logoImg.height, 90 / logoImg.width);
    const w = logoImg.width * scale, h = logoImg.height * scale;
    if (margen) page.drawRectangle({ x: M, y: y - 30, width: w + margen * 2, height: 30, color: DARK });
    page.drawImage(logoImg, { x: M + margen, y: y - 15 - h / 2, width: w, height: h });
    textX = M + w + margen * 2 + 10;
  }
  const issued = (o.issuedAt || new Date()).toLocaleDateString("es-CL", { timeZone: "America/Santiago" });
  text(o.businessName, textX, y - 12, 12, bold);
  text(rental ? "Recibo de arriendo" : "Recibo de comisión", textX, y - 26, 9, font, GRAY);
  textRight(o.monthLabel, R, y - 12, 12, bold);
  textRight(`Emitido el ${issued}`, R, y - 26, 9, font, GRAY);
  y -= 44;

  // Profesional y total en una franja.
  const owed = pro.total < 0;
  // Un total NEGATIVO significa cosas distintas: en comision el profesional se llevo mas de lo que gano (el debe al
  // negocio); en arriendo los descuentos superan lo que debia pagar (el negocio le debe a el).
  const totalLabel = owed
    ? (rental ? "El negocio le debe al profesional" : "El profesional le debe al negocio")
    : rental ? "Total a cobrar" : "Total a pagar";
  page.drawRectangle({ x: M, y: y - 52, width: R - M, height: 52, color: SOFT });
  text(pro.name, M + 14, y - 23, 15, bold);
  const registro = pro.paidAt ? ` (${new Date(pro.paidAt).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}${pro.paidBy ? `, ${pro.paidBy}` : ""})` : "";
  text(`${rental ? "Cobrado" : "Pagado"} ${clp(pro.paid)}${registro}  ·  Pendiente ${clp(pro.pending)}`, M + 14, y - 40, 8.5, font, GRAY);
  textRight(totalLabel, R - 14, y - 17, 8.5, font, GRAY);
  textRight(clp(Math.abs(pro.total)), R - 14, y - 41, 22, bold);
  y -= 70;

  // Todo lo demas son bloques de alto conocido: asi se reparten en hojas y las firmas nunca quedan solas.
  const bloques: Array<{ alto: number; draw: () => void; junto?: number; tabla?: boolean }> = [];
  const titulo = (t: string, derecha: string[] = []) => bloques.push({ alto: 24, draw: () => {
    text(t, M, y - 8, 8.5, bold, GRAY);
    derecha.forEach((d, i) => textRight(d, R - (derecha.length - 1 - i) * 90, y - 8, 8.5, bold, GRAY));
    rule(y - 14, DARK, 0.8);
    y -= 24;
  } });
  const fila = (nombre: string, monto: number, opt: { menos?: boolean; nota?: string; cantidad?: number; fuerte?: boolean } = {}) => bloques.push({ alto: 18, draw: () => {
    const f = opt.fuerte ? bold : font;
    text(fit(nombre, 300, 9.5), M, y - 8, 9.5, f);
    if (opt.nota) text(fit(opt.nota, R - M - 110 - Math.min(300, f.widthOfTextAtSize(safe(nombre), 9.5)), 7.5), M + Math.min(300, f.widthOfTextAtSize(safe(nombre), 9.5)) + 8, y - 8, 7.5, font, GRAY);
    if (opt.cantidad !== undefined) textRight(String(opt.cantidad), R - 90, y - 8, 9.5, font, GRAY);
    textRight(`${opt.menos ? "-" : ""}${clp(monto)}`, R, y - 8, 9.5, f, opt.menos ? RED : DARK);
    rule(y - 13);
    y -= 18;
  } });
  const espacio = (alto: number) => bloques.push({ alto, draw: () => { y -= alto; } });

  titulo(rental ? "ARRIENDO Y AJUSTES" : "TU PAGO", ["MONTO"]);
  // En arriendo el valor base es lo que el profesional debe (descuenta); en comision es lo que gana (suma).
  if (!rental && pro.tramos) {
    for (const t of pro.tramos) fila(etiquetaTramo(t), t.monto, { nota: `de ${clp(t.servicios)}` });
  } else fila(pro.baseLabel, pro.base);
  for (const l of pro.lines) fila(l.label, l.amount, { menos: l.effect !== 1, nota: l.reason ? `${l.reason}${l.by ? ` - ${l.by}` : ""}` : undefined });
  fila(rental ? "Total" : "Total a pagar", Math.abs(pro.total), { fuerte: true });

  // Detalle de TODAS las ventas del mes, agrupadas por dia (la fecha se escribe una vez, con el total del dia).
  const sd = o.sales;
  const MEDIOS: Record<string, string> = { cash: "Efectivo", debit_card: "Débito", credit_card: "Crédito", transfer: "Transf.", mixed: "Mixto", mercadopago: "M. Pago" };
  // Privacidad: solo nombre de pila e inicial del apellido.
  const corto = (n: string) => { const p = String(n || "").trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0] || "-"; };
  const cF = M, cC = M + 40, cD = M + 142, cP = M + 344, cT = R - 58;
  const columnas = () => {
    text("Hora", cF, y - 8, 7.5, bold, GRAY); text("Cliente", cC, y - 8, 7.5, bold, GRAY); text("Detalle", cD, y - 8, 7.5, bold, GRAY); text("Pago", cP, y - 8, 7.5, bold, GRAY);
    textRight("Propina", cT, y - 8, 7.5, bold, GRAY); textRight("Total", R, y - 8, 7.5, bold, GRAY);
    rule(y - 13, DARK, 0.8); y -= 18;
  };
  if (sd && sd.ventas.length > 0) {
    const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    const anio = Number(o.monthLabel.split(" ")[1]) || new Date().getFullYear();
    const dia = (fecha: string) => fecha.split(" ")[0];
    const totalDia = new Map<string, number>();
    for (const v of sd.ventas) totalDia.set(dia(v.fecha), (totalDia.get(dia(v.fecha)) || 0) + v.total);
    const cambios = (sd.tramos || []).slice(1).map((t) => ({ desde: t.desde, rate: t.rate }));
    espacio(14);
    titulo("DETALLE DE VENTAS", [`${sd.ventas.length} VENTAS`]);
    bloques.push({ alto: 18, junto: 40, draw: columnas });
    let diaActual = "";
    for (const v of sd.ventas) {
      if (dia(v.fecha) !== diaActual) {
        diaActual = dia(v.fecha);
        const [d, m] = diaActual.split("/").map(Number);
        const iso = `${anio}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const nombre = `${DIAS[new Date(`${iso}T12:00:00Z`).getUTCDay()]} ${d} de ${MESES[m - 1] || ""}`;
        const cambio = cambios.find((c) => c.desde <= iso);
        if (cambio) cambios.splice(cambios.indexOf(cambio), 1);
        const total = totalDia.get(diaActual) || 0;
        bloques.push({ alto: 16, junto: 20, tabla: true, draw: () => {
          text(nombre, M, y - 9, 8.5, bold);
          if (cambio) text(`Desde aquí ${cambio.rate}%`, M + bold.widthOfTextAtSize(safe(nombre), 8.5) + 10, y - 9, 7.5, font, GRAY);
          textRight(clp(total), R, y - 9, 8.5, bold);
          y -= 16;
        } });
      }
      const lineas = (v.items.length ? v.items : [null]).map((it) => !it ? { t: "(sin detalle)", prod: false } : {
        prod: it.tipo === "producto",
        t: fit(`${it.cantidad > 1 ? `${it.cantidad}x ` : ""}${it.nombre}${v.items.length > 1 ? ` ${clp(it.total)}` : ""}${it.tipo === "producto" ? (it.comisionProducto > 0 ? ` · comisión ${clp(it.comisionProducto)}` : " · producto, sin comisión") : ""}`, cP - cD - 8, 7.5),
      });
      const alto = 14 + (lineas.length - 1) * 10;
      bloques.push({ alto, tabla: true, draw: () => {
        text((v.fecha || "").split(" ")[1] || "", cF, y - 9, 7.5, font, GRAY); text(fit(corto(v.cliente), cD - cC - 6, 7.5), cC, y - 9, 7.5);
        lineas.forEach((l, k) => text(l.t, cD, y - 9 - k * 10, 7.5, font, l.prod ? GRAY : DARK));
        text(MEDIOS[v.medio] || v.medio || "-", cP, y - 9, 7.5, font, GRAY);
        textRight(v.propina > 0 ? clp(v.propina) : "-", cT, y - 9, 7.5, font, GRAY); textRight(clp(v.total), R, y - 9, 7.5);
        rule(y - alto + 1, LINE, 0.4);
        y -= alto;
      } });
    }
  }

  // Impuesto SII del profesional (migracion 117): solo informativo, no cambia el total de arriba.
  const tax = pro.tax;
  if (tax && tax.kind !== "none") {
    const rate = String(tax.rate).replace(".", ",");
    espacio(14);
    titulo("IMPUESTO SII (informativo, no incluido en el total)");
    if (tax.kind === "retencion") {
      fila("Boleta de honorarios a emitir por el profesional", tax.documentTotal);
      fila(`Retencion ${rate}% (la declara el negocio)`, tax.amount, { menos: true });
      fila("Neto de la boleta", tax.finalAmount, { fuerte: true });
    } else {
      fila(`Base: ${rental ? "arriendo" : "comision"}`, tax.base);
      fila(`IVA ${rate}%`, tax.amount);
      fila(rental ? "Total del arriendo con IVA" : "Total de la factura con IVA", tax.documentTotal, { fuerte: true });
    }
  }

  const nuevaHoja = () => {
    page = pdf.addPage([W, H]); y = H - M;
    text(`${o.businessName} - ${pro.name} - ${o.monthLabel} (continuacion)`, M, y - 8, 9, font, GRAY);
    y -= 26;
  };
  bloques.forEach((b, i) => {
    // Las ultimas filas viajan junto a las firmas.
    const necesita = i >= bloques.length - 3 ? bloques.slice(i).reduce((a, x) => a + x.alto, 0) + FIRMAS : b.alto + (b.junto || 12);
    if (y - necesita < PIE) { nuevaHoja(); if (b.tabla) columnas(); }
    b.draw();
  });

  y -= 46;
  page.drawLine({ start: { x: M, y }, end: { x: M + 170, y }, thickness: 0.6, color: GRAY });
  page.drawLine({ start: { x: R - 170, y }, end: { x: R, y }, thickness: 0.6, color: GRAY });
  text("Firma profesional", M, y - 12, 8, font, GRAY);
  textRight("Firma administración", R, y - 12, 8, font, GRAY);
  const all = pdf.getPages();
  all.forEach((pg, k) => {
    page = pg;
    text("Documento de apoyo generado con re-booking", M, 24, 7, font, GRAY);
    textRight(`${k + 1}/${all.length}`, R, 24, 7, font, GRAY);
  });

  return pdf.save();
}
