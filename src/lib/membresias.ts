// Membresías para clientes finales: tipos, validación y cálculo del valor.
// Sin valores fijos de ningún negocio: todo sale de lo que el negocio configura.

export type Modalidad = "todas" | "mensual" | "prepago";
// role 'principal' = servicio incluido (cuenta para el valor); 'extra' = regalo o incentivo.
// rule (solo regalos): 'una_vez_al_mes' = la cantidad es al mes; 'cada_sesion' = va en cada visita.
export interface ServicioPlan { service_id: string; role: "principal" | "extra"; quantity: number; rule: "una_vez_al_mes" | "cada_sesion" | null; choice_group: string | null; applies_to: Modalidad }
export interface PrecioPlan { kind: "mensual" | "prepago"; months: number; price: number; active: boolean }
export interface Rango { desde: string; hasta: string }
export interface AjustesPlan {
  tipo: "individual" | "familiar" | "mixto";
  personas: number;                  // familiar/mixto: cuántas personas comparten
  mesesMinimos: number;              // permanencia mínima (1 = sin mínimo)
  rangos: Rango[];                   // fechas en que se vende/usa; vacío = siempre
  dias: number[];                    // 1 = lunes ... 7 = domingo; vacío = todos
  horaDesde: string; horaHasta: string;
  profesionalIds: string[];          // vacío = todos
  reserva: { modo: "al_pagar" | "dias_mes"; diaDesde: number; diaHasta: number };
  mover: { on: boolean; horasAntes: number };
  // Citas siguientes (2.ª, 3.ª…): cómo y cuándo se agendan.
  siguientes: {
    todasDesdeYa: boolean;           // al pagar puede dejar agendadas todas las citas del mes (respetando el rango entre citas)
    conCodigo: boolean;              // puede reservarlas desde ya con su código de cliente en el link de reserva
    correo: boolean; correoDias: number; // correo para agendar la siguiente, N días después de cada visita
    separacionMin: number; separacionMax: number; // días entre una cita y la siguiente (rango permitido)
  };
  terminos: string;
  consumibles: Consumible[];         // productos del inventario de regalo
  extrasLibres: ExtraLibre[];        // extras escritos a mano (ej. "Bebida de cortesía")
}
export type Frecuencia = "mes" | "visita";
export interface Consumible { product_id: string; cantidad: number; frecuencia: Frecuencia }
export interface ExtraLibre { texto: string; valor: number; cantidad: number; frecuencia: Frecuencia }
export interface PlanMembresia { id?: string; name: string; description?: string | null; max_members?: number | null; active: boolean; servicios: ServicioPlan[]; precios: PrecioPlan[]; settings: AjustesPlan }

export const AJUSTES_VACIOS: AjustesPlan = {
  tipo: "individual", personas: 2, mesesMinimos: 1, rangos: [], dias: [], horaDesde: "", horaHasta: "", profesionalIds: [],
  reserva: { modo: "al_pagar", diaDesde: 1, diaHasta: 5 }, mover: { on: true, horasAntes: 48 }, siguientes: { todasDesdeYa: true, conCodigo: true, correo: true, correoDias: 7, separacionMin: 7, separacionMax: 21 }, terminos: "", consumibles: [], extrasLibres: [],
};

const ent = (v: unknown) => Math.round(Number(v));
const hora = (v: unknown) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : "");
const fecha = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export function limpiarAjustes(a: Partial<AjustesPlan> | undefined): AjustesPlan | string {
  const s = { ...AJUSTES_VACIOS, ...(a || {}) };
  const tipo = s.tipo === "familiar" || s.tipo === "mixto" ? s.tipo : "individual";
  const personas = tipo === "individual" ? 1 : ent(s.personas);
  if (tipo !== "individual" && !(personas >= 2 && personas <= 10)) return "Personas por membresía: entre 2 y 10";
  const mesesMinimos = ent(s.mesesMinimos) || 1;
  if (!(mesesMinimos >= 1 && mesesMinimos <= 24)) return "Meses mínimos: entre 1 y 24";
  const rangos: Rango[] = [];
  for (const r of Array.isArray(s.rangos) ? s.rangos : []) {
    const desde = fecha(r?.desde), hasta = fecha(r?.hasta);
    if (!desde && !hasta) continue;
    if (!desde || !hasta) return "Cada rango de fechas necesita desde y hasta";
    if (hasta < desde) return "Hay un rango de fechas que termina antes de empezar";
    rangos.push({ desde, hasta });
  }
  const dias = Array.from(new Set((Array.isArray(s.dias) ? s.dias : []).map(ent).filter((d) => d >= 1 && d <= 7))).sort();
  const horaDesde = hora(s.horaDesde), horaHasta = hora(s.horaHasta);
  if (horaDesde && horaHasta && horaHasta <= horaDesde) return "El horario termina antes de empezar";
  const profesionalIds = (Array.isArray(s.profesionalIds) ? s.profesionalIds : []).filter((x) => typeof x === "string").slice(0, 100);
  const modo = s.reserva?.modo === "dias_mes" ? "dias_mes" : "al_pagar";
  const diaDesde = ent(s.reserva?.diaDesde) || 1, diaHasta = ent(s.reserva?.diaHasta) || 5;
  if (modo === "dias_mes" && !(diaDesde >= 1 && diaHasta <= 28 && diaDesde <= diaHasta)) return "Días para reservar: entre el 1 y el 28, y el primero antes del segundo";
  const horasAntes = ent(s.mover?.horasAntes) || 0;
  if (s.mover?.on && !(horasAntes >= 1 && horasAntes <= 168)) return "Para mover la hora: entre 1 y 168 horas antes";
  const frec = (f: unknown): Frecuencia => (f === "visita" ? "visita" : "mes");
  const cant = (c: unknown) => Math.min(60, Math.max(1, ent(c) || 1));
  const consumibles: Consumible[] = [];
  for (const c of Array.isArray(s.consumibles) ? s.consumibles : []) {
    if (!c?.product_id || typeof c.product_id !== "string" || consumibles.some((x) => x.product_id === c.product_id)) continue;
    consumibles.push({ product_id: c.product_id, cantidad: cant(c.cantidad), frecuencia: frec(c.frecuencia) });
  }
  const extrasLibres: ExtraLibre[] = [];
  for (const x of Array.isArray(s.extrasLibres) ? s.extrasLibres : []) {
    const texto = String(x?.texto || "").trim().slice(0, 80);
    if (!texto) continue;
    extrasLibres.push({ texto, valor: Math.max(0, ent(x.valor) || 0), cantidad: cant(x.cantidad), frecuencia: frec(x.frecuencia) });
  }
  const sg = { ...AJUSTES_VACIOS.siguientes, ...(s.siguientes || {}) };
  const correoDias = ent(sg.correoDias) || 7, separacionMin = ent(sg.separacionMin) || 0, separacionMax = ent(sg.separacionMax) || 0;
  if (sg.correo && !(correoDias >= 1 && correoDias <= 60)) return "El correo para agendar debe salir entre 1 y 60 días después de la visita";
  if (!(separacionMin >= 0 && separacionMax >= 1 && separacionMax <= 90 && separacionMin <= separacionMax)) return "Días entre citas: el mínimo no puede ser mayor que el máximo (máximo hasta 90)";
  const siguientes = { todasDesdeYa: !!sg.todasDesdeYa, conCodigo: !!sg.conCodigo, correo: !!sg.correo, correoDias, separacionMin, separacionMax };
  return {
    siguientes,
    consumibles: consumibles.slice(0, 30), extrasLibres: extrasLibres.slice(0, 20),
    tipo, personas, mesesMinimos, rangos, dias, horaDesde, horaHasta, profesionalIds,
    reserva: { modo, diaDesde, diaHasta }, mover: { on: !!s.mover?.on, horasAntes: horasAntes || 24 },
    terminos: String(s.terminos || "").slice(0, 4000),
  };
}

export function limpiarPlan(p: PlanMembresia | undefined): { plan: PlanMembresia & { credits_per_month: number } } | { error: string } {
  if (!p || typeof p !== "object") return { error: "Faltan los datos del plan" };
  const name = String(p.name || "").trim().slice(0, 60);
  if (!name) return { error: "Ponle un nombre a la membresía" };
  const max = p.max_members == null || (p.max_members as any) === "" ? null : ent(p.max_members);
  if (max !== null && !(max >= 1)) return { error: "El tope de socios debe ser 1 o más (o vacío)" };

  const vistos = new Set<string>();
  const servicios: ServicioPlan[] = [];
  for (const s of Array.isArray(p.servicios) ? p.servicios : []) {
    if (!s?.service_id || typeof s.service_id !== "string") continue;
    const role = s.role === "extra" ? "extra" : "principal";
    const clave = `${s.service_id}|${role}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const quantity = ent(s.quantity) || 1;
    if (!(quantity >= 1 && quantity <= 60)) return { error: "Cantidad por servicio: entre 1 y 60" };
    const applies_to: Modalidad = s.applies_to === "mensual" || s.applies_to === "prepago" ? s.applies_to : "todas";
    servicios.push({ service_id: s.service_id, role, quantity, applies_to, rule: role === "extra" ? (s.rule === "cada_sesion" ? "cada_sesion" : "una_vez_al_mes") : null, choice_group: role === "extra" && s.choice_group ? String(s.choice_group).slice(0, 20) : null });
  }
  if (!servicios.some((s) => s.role === "principal")) return { error: "Elige al menos un servicio incluido" };

  const precios: PrecioPlan[] = [];
  for (const x of Array.isArray(p.precios) ? p.precios : []) {
    const kind = x?.kind === "prepago" ? "prepago" : "mensual";
    const months = kind === "mensual" ? 1 : ent(x.months);
    const price = ent(x.price);
    if (kind === "prepago" && !(months >= 2 && months <= 24)) return { error: "El prepago debe ser de 2 a 24 meses" };
    if (!(price > 0)) return { error: "Ponle el valor de la membresía" };
    precios.push({ kind, months, price, active: x.active !== false });
  }
  if (!precios.length) return { error: "Agrega al menos una forma de pago (mensual o prepago)" };
  if (precios.filter((x) => x.kind === "mensual").length > 1) return { error: "Solo puede haber un pago mensual" };

  const settings = limpiarAjustes(p.settings);
  if (typeof settings === "string") return { error: settings };
  const credits = servicios.filter((s) => s.role === "principal").reduce((t, s) => t + s.quantity, 0);
  return { plan: { id: p.id || undefined, name, description: String(p.description || "").trim().slice(0, 300) || null, max_members: max, active: p.active !== false, servicios, precios, settings, credits_per_month: credits } };
}

// Detalle del valor de un mes: cada servicio con su cantidad y precio normal; los regalos aparte.
// "Valor unitario" = lo que sale cada servicio dentro de la membresía (el descuento se reparte en proporción).
export function detalleValor(servicios: ServicioPlan[], precioMes: number, precioDe: (id: string) => number, kind: "mensual" | "prepago" = "mensual") {
  const vale = servicios.filter((s) => s.applies_to === "todas" || s.applies_to === kind);
  const visitas = vale.filter((s) => s.role === "principal").reduce((t, s) => t + s.quantity, 0);
  const filas = vale.map((s) => {
    const cant = s.role === "extra" && s.rule === "cada_sesion" ? visitas : s.quantity;
    return { s, cant, unitario: precioDe(s.service_id), normal: precioDe(s.service_id) * cant };
  });
  const incluidos = filas.filter((f) => f.s.role === "principal");
  const regalos = filas.filter((f) => f.s.role === "extra");
  const normalIncluidos = incluidos.reduce((t, f) => t + f.normal, 0);
  const normalRegalos = regalos.reduce((t, f) => t + f.normal, 0);
  const normal = normalIncluidos + normalRegalos;
  const factor = normalIncluidos > 0 ? precioMes / normalIncluidos : 0;
  return {
    visitas,
    incluidos: incluidos.map((f) => ({ ...f, enMembresia: Math.round(f.unitario * factor) })),
    regalos,
    normalIncluidos, normalRegalos, normal,
    ahorro: Math.max(0, normal - precioMes),
    pct: normal > 0 ? Math.round((Math.max(0, normal - precioMes) / normal) * 1000) / 10 : 0,
  };
}

export const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

export const TERMINOS_BASE = [
  "• La membresía se cobra automáticamente cada mes hasta que la canceles.",
  "• Las sesiones no usadas en el mes no se acumulan.",
  "• La membresía es personal e intransferible, salvo en planes familiares.",
  "• Si no llegas a tu hora sin avisar, la sesión se descuenta igual.",
].join("\n");

// Etapa de prueba: el menú solo aparece en Estudio Levels (y su copia de pruebas). Después se abre a todos.
export function membresiasVisibles(nombreNegocio?: string | null): boolean {
  return /levels/i.test(nombreNegocio || "");
}
