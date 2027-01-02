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
const FIRMAS = 80; // alto que ocupan las firmas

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
  sales?: ProSalesDetail | null; // detalle de todas las ventas del mes (paginas siguientes)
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

  const W = 595.28, H = 841.89, M = 52, R = W - M;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const text = (t: string, x: number, yy: number, size: number, f: PDFFont = font, color = DARK) =>
    page.drawText(safe(t), { x, y: yy, size, font: f, color });
  const textRight = (t: string, xr: number, yy: number, size: number, f: PDFFont = font, color = DARK) =>
    page.drawText(safe(t), { x: xr - f.widthOfTextAtSize(safe(t), size), y: yy, size, font: f, color });
  // Etiqueta pequeña en mayusculas con letras separadas.
  const label = (t: string, x: number, yy: number, color = GRAY, alignRight = false) => {
    const chars = Array.from(safe(t.toUpperCase())), size = 7, gap = 0.9;
    const width = chars.reduce((a, c) => a + bold.widthOfTextAtSize(c, size) + gap, -gap);
    let cx = alignRight ? x - width : x;
    for (const c of chars) { page.drawText(c, { x: cx, y: yy, size, font: bold, color }); cx += bold.widthOfTextAtSize(c, size) + gap; }
  };
  const rule = (yy: number, color = LINE, thickness = 0.6) => page.drawLine({ start: { x: M, y: yy }, end: { x: R, y: yy }, thickness, color });
  const ensure = (need: number) => {
    if (y - need < M + 24) { page = pdf.addPage([W, H]); y = H - M; }
  };

  // Encabezado: logo y negocio a la izquierda, tipo y mes a la derecha.
  let textX = M;
  if (logoImg) {
    const margen = o.logo && logoEsClaro(o.logo) ? 6 : 0; // logo claro: va sobre un cuadro oscuro
    const maxH = 34 - margen * 2, scale = Math.min(maxH / logoImg.height, 110 / logoImg.width);
    const w = logoImg.width * scale, h = logoImg.height * scale;
    if (margen) page.drawRectangle({ x: M, y: y - 34, width: w + margen * 2, height: 34, color: DARK });
    page.drawImage(logoImg, { x: M + margen, y: y - margen - h - (margen ? 0 : (34 - h) / 2), width: w, height: h });
    textX = M + w + margen * 2 + 12;
  }
  text(o.businessName, textX, y - 22, 13, bold);
  label(rental ? "Recibo de arriendo" : "Recibo de comisión", R, y - 11, GRAY, true);
  textRight(o.monthLabel, R, y - 30, 13, font);
  y -= 78;

  // Profesional y total, lo primero que se ve.
  const owed = pro.total < 0;
  // Un total NEGATIVO significa cosas distintas: en comision el profesional se llevo mas de lo que gano (el debe al
  // negocio); en arriendo los descuentos superan lo que debia pagar (el negocio le debe a el).
  const totalLabel = owed
    ? (rental ? "El negocio le debe al profesional" : "El profesional le debe al negocio")
    : rental ? "Total a cobrar al profesional" : "Total a pagar al profesional";
  const issued = (o.issuedAt || new Date()).toLocaleDateString("es-CL", { timeZone: "America/Santiago" });
  label("Profesional", M, y);
  text(pro.name, M, y - 22, 17, bold);
  text(`Emitido el ${issued}`, M, y - 40, 8.5, font, GRAY);
  label(totalLabel, R, y, GRAY, true);
  textRight(clp(Math.abs(pro.total)), R, y - 30, 28, bold);
  textRight(`${rental ? "Cobrado" : "Pagado"} ${clp(pro.paid)}   ·   Pendiente ${clp(pro.pending)}`, R, y - 46, 8.5, font, GRAY);
  y -= 68;
  if (pro.paidAt) {
    textRight(`Último registro: ${new Date(pro.paidAt).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}${pro.paidBy ? ` - ${pro.paidBy}` : ""}`, R, y + 8, 7.5, font, GRAY);
    y -= 6;
  }
  rule(y, DARK, 1);
  y -= 22;

  // Tabla de conceptos.
  label("Concepto", M, y);
  label("Monto", R, y, GRAY, true);
  y -= 24;

  const row = (title: string, amount: number, minus: boolean, sub?: string, reserva = 0) => {
    ensure((sub ? 40 : 28) + reserva);
    text(title, M, y, 10.5);
    textRight(`${minus ? "-" : ""}${clp(amount)}`, R, y, 10.5, font, minus ? RED : DARK);
    if (sub) { y -= 12; text(sub, M, y, 8, font, GRAY); }
    y -= 11;
    rule(y);
    y -= 19;
  };

  // En arriendo el valor base es lo que el profesional debe (descuenta); en comision es lo que gana (suma).
  if (!rental && pro.tramos) {
    for (const t of pro.tramos) row(etiquetaTramo(t), t.monto, false, `${t.rate}% de ${clp(t.servicios)} en servicios`);
  } else row(pro.baseLabel, pro.base, rental);
  if (pro.lines.length === 0) {
    ensure(24);
    text("Sin otros movimientos este mes.", M, y, 9, font, GRAY);
    y -= 24;
  }
  // Sin detalle de ventas ni impuesto, los ultimos movimientos viajan junto a las firmas.
  const sigueAlgo = !!o.sales || (!!pro.tax && pro.tax.kind !== "none");
  pro.lines.forEach((l, i) => {
    const reserva = !sigueAlgo && i >= pro.lines.length - 2 ? (pro.lines.length - 1 - i) * 42 + FIRMAS : 0;
    row(l.label, l.amount, l.effect !== 1, l.reason ? `${l.reason}${l.by ? ` - ${l.by}` : ""}` : undefined, reserva);
  });

  // Impuesto SII del profesional (migracion 117): solo informativo, no cambia el total de arriba.
  const tax = pro.tax;
  if (tax && tax.kind !== "none") {
    const rate = String(tax.rate).replace(".", ",");
    ensure(96);
    y -= 10;
    label("Impuesto SII (informativo, no incluido en el total)", M, y);
    y -= 20;
    const taxRow = (label: string, amountText: string, strong = false) => {
      ensure(20);
      text(label, M, y, 10, strong ? bold : font, DARK);
      textRight(amountText, W - M, y, 10, strong ? bold : font, DARK);
      y -= 16;
    };
    if (tax.kind === "retencion") {
      taxRow("Boleta de honorarios a emitir por el profesional", clp(tax.documentTotal));
      taxRow(`Retencion ${rate}% (la declara el negocio)`, `-${clp(tax.amount)}`);
      taxRow("Neto de la boleta", clp(tax.finalAmount), true);
    } else {
      taxRow(`Base: ${rental ? "arriendo" : "comision"}`, clp(tax.base));
      taxRow(`IVA ${rate}%`, `+${clp(tax.amount)}`);
      taxRow(rental ? "Total del arriendo con IVA" : "Total de la factura con IVA", clp(tax.documentTotal), true);
    }
    y -= 4;
  }

  // ---- Detalle de TODAS las ventas del mes ----
  if (o.sales) {
    const sd = o.sales;
    const MEDIOS: Record<string, string> = { cash: "Efectivo", debit_card: "Débito", credit_card: "Crédito", transfer: "Transf.", mixed: "Mixto", mercadopago: "M. Pago" };
    // Privacidad: solo nombre de pila e inicial del apellido.
    const corto = (n: string) => { const p = String(n || "").trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0] || "-"; };
    const wrap = (t: string, width: number, size: number, f: PDFFont = font): string[] => {
      const words = safe(t).split(/\s+/).filter(Boolean); const lines: string[] = []; let cur = "";
      for (const w of words) { const next = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(next, size) <= width) cur = next; else { if (cur) lines.push(cur); cur = w; } }
      if (cur) lines.push(cur);
      return lines.length ? lines : ["-"];
    };
    // El detalle continua en la misma hoja si hay espacio (evita hojas casi vacias); si no, abre una nueva.
    ensure(190);
    y -= 26;
    text("Detalle de ventas", M, y, 13, bold);
    textRight(`${sd.resumen.ventas} ventas`, R, y, 9, font, GRAY);
    y -= 14;

    // Resumen en un recuadro suave: solo datos que no estan ya en la tabla de conceptos.
    const datos: Array<[string, string]> = [
      ["Atenciones", String(sd.ventas.filter((v) => v.servicios > 0).length)],
      ["Servicios", clp(sd.resumen.servicios)],
      ["Promedio por atención", clp(sd.resumen.servicios / Math.max(1, sd.ventas.filter((v) => v.servicios > 0).length))],
      ["Productos vendidos", clp(sd.resumen.productos)],
    ];
    const cw = (R - M) / datos.length;
    page.drawRectangle({ x: M, y: y - 46, width: R - M, height: 46, color: SOFT });
    datos.forEach(([k, v], i) => {
      text(k, M + 14 + i * cw, y - 18, 7.5, font, GRAY);
      text(v, M + 14 + i * cw, y - 33, 11, bold);
    });
    y -= 72;

    const cF = M, cC = M + 44, cD = M + 150, cP = M + 332, cT = R - 56, cTot = R;
    const header = () => {
      label("Hora", cF, y); label("Cliente", cC, y); label("Detalle", cD, y); label("Pago", cP, y);
      label("Propina", cT, y, GRAY, true); label("Total", cTot, y, GRAY, true); y -= 8; rule(y, DARK, 0.8); y -= 15;
    };
    header();
    if (sd.ventas.length === 0) { text("Sin ventas este mes.", M, y, 9, font, GRAY); y -= 16; }
    // Las ventas van agrupadas por dia: la fecha se escribe una vez, con el total del dia.
    const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    const anio = Number(o.monthLabel.split(" ")[1]) || new Date().getFullYear();
    const dia = (f: string) => f.split(" ")[0];
    const porDia = new Map<string, { total: number; fecha: string }>();
    for (const v of sd.ventas) {
      const [d, m] = dia(v.fecha).split("/").map(Number);
      const iso = `${anio}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const g = porDia.get(dia(v.fecha)) || { total: 0, fecha: iso };
      g.total += v.total; porDia.set(dia(v.fecha), g);
    }
    const tituloDia = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`; };
    // Dia en que empieza a regir cada % nuevo dentro del mes.
    const cambios = (sd.tramos || []).slice(1).map((t) => ({ desde: t.desde, rate: t.rate }));
    let diaActual = "";
    const filasVenta = sd.ventas.map((v) => {
      const itemLines: Array<{ t: string; prod: boolean }> = [];
      if (v.items.length === 0) itemLines.push({ t: "(sin detalle)", prod: false });
      for (const it of v.items) {
        const nombre = `${it.cantidad > 1 ? `${it.cantidad}x ` : ""}${it.nombre}${v.items.length > 1 ? ` ${clp(it.total)}` : ""}${it.tipo === "producto" ? (it.comisionProducto > 0 ? ` · producto, comisión ${clp(it.comisionProducto)}` : " · producto, sin comisión") : ""}`;
        for (const l of wrap(nombre, 172, 7.5)) itemLines.push({ t: l, prod: it.tipo === "producto" });
      }
      return { v, itemLines, need: itemLines.length * 10 + 9 };
    });
    filasVenta.forEach(({ v, itemLines, need }, i) => {
      // Las ultimas ventas viajan junto a las firmas: asi nunca queda una hoja solo con las firmas.
      const cola = i >= filasVenta.length - 3 ? filasVenta.slice(i).reduce((a, f) => a + f.need, 0) + FIRMAS : need;
      const nuevoDia = dia(v.fecha) !== diaActual;
      const salta = y - cola - (nuevoDia ? 24 : 0) < M + 10;
      if (salta) { page = pdf.addPage([W, H]); y = H - M; header(); }
      if (nuevoDia || salta) {
        const g = porDia.get(dia(v.fecha))!;
        const cambio = nuevoDia ? cambios.find((c) => c.desde <= g.fecha) : undefined;
        if (cambio) cambios.splice(cambios.indexOf(cambio), 1);
        const titulo = tituloDia(g.fecha) + (nuevoDia ? "" : " (continuación)");
        text(titulo, M, y - 2, 8.5, bold);
        if (cambio) text(`Desde aquí ${cambio.rate}%`, M + bold.widthOfTextAtSize(safe(titulo), 8.5) + 10, y - 2, 7.5, font, GRAY);
        textRight(clp(g.total), R, y - 2, 8.5, bold);
        y -= 17;
        diaActual = dia(v.fecha);
      }
      text(v.fecha.split(" ")[1] || "", cF, y, 7.5, font, GRAY); text(corto(v.cliente), cC, y, 7.5);
      itemLines.forEach((l, k) => text(l.t, cD, y - k * 10, 7.5, font, l.prod ? GRAY : DARK));
      text(MEDIOS[v.medio] || v.medio || "-", cP, y, 7.5, font, GRAY);
      textRight(v.propina > 0 ? clp(v.propina) : "-", cT, y, 7.5, font, GRAY); textRight(clp(v.total), cTot, y, 7.5);
      y -= need;
      rule(y + need - (itemLines.length - 1) * 10 - 7, LINE, 0.4); // bajo el ultimo renglon, sin cruzar texto
    });
  }

  // Firmas al FINAL del documento, justo despues del ultimo contenido.
  if (y - FIRMAS < M + 10) {
    page = pdf.addPage([W, H]); y = H - M;
    text(`${o.businessName} - ${pro.name} - ${o.monthLabel} (continuacion)`, M, y - 6, 9, font, GRAY);
    y -= 34;
    text(totalLabel, M, y, 11, bold);
    textRight(clp(Math.abs(pro.total)), R, y, 13, bold);
    y -= 14;
  }
  y -= 58;
  page.drawLine({ start: { x: M, y }, end: { x: M + 180, y }, thickness: 0.6, color: GRAY });
  page.drawLine({ start: { x: R - 180, y }, end: { x: R, y }, thickness: 0.6, color: GRAY });
  text("Firma profesional", M, y - 12, 8, font, GRAY);
  textRight("Firma administración", R, y - 12, 8, font, GRAY);
  const all = pdf.getPages();
  all.forEach((pg, k) => {
    page = pg;
    text("Documento de apoyo generado con re-booking", M, 28, 7, font, GRAY);
    textRight(`${pro.name} · ${o.monthLabel} · ${k + 1}/${all.length}`, R, 28, 7, font, GRAY);
  });

  return pdf.save();
}
