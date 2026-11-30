// «Diseño de agenda»: la decoración de fondo de la página de reservas, igual para todos los negocios. La elige el super admin.
export type TipoForma =
  | "circulo" | "cuadrado" | "triangulo" | "asterisco" | "cruz" | "arco" | "cuadradoRelleno"
  | "copo" | "pino" | "regalo" | "esfera" | "estrella" | "baston" | "campana"
  | "corazon" | "sol" | "hoja" | "flor" | "calabaza" | "murcielago" | "volantin" | "fuego" | "gota" | "paraguas";

export interface Tema { id: string; nombre: string; epoca: string; opacidad: number; cae?: TipoForma; piezas: { tipo: TipoForma; color?: string }[] }

// Sin color = usa el color principal de cada negocio.
export const TEMAS: Tema[] = [
  { id: "clasico", nombre: "Clásico", epoca: "El diseño de siempre, con el color de cada negocio", opacidad: 30, piezas: [] },
  { id: "navidad", nombre: "Navidad", epoca: "Diciembre", opacidad: 60, cae: "copo", piezas: [
    { tipo: "pino", color: "#22A05A" }, { tipo: "regalo", color: "#E0453E" }, { tipo: "esfera", color: "#E0453E" }, { tipo: "estrella", color: "#F2B92E" },
    { tipo: "baston", color: "#E0453E" }, { tipo: "campana", color: "#F2B92E" }, { tipo: "copo", color: "#7FC4EA" }, { tipo: "esfera", color: "#22A05A" } ] },
  { id: "ano_nuevo", nombre: "Año Nuevo", epoca: "Fin de diciembre y comienzos de enero", opacidad: 55, piezas: [
    { tipo: "fuego", color: "#F2B92E" }, { tipo: "estrella", color: "#F2B92E" }, { tipo: "fuego", color: "#E65A9A" }, { tipo: "circulo", color: "#7FC4EA" }, { tipo: "fuego", color: "#7C6CF0" }, { tipo: "estrella", color: "#BFC5CE" } ] },
  { id: "verano", nombre: "Verano", epoca: "Enero y febrero", opacidad: 50, piezas: [
    { tipo: "sol", color: "#F59E0B" }, { tipo: "circulo", color: "#0EA5E9" }, { tipo: "flor", color: "#F97360" }, { tipo: "arco", color: "#0EA5E9" }, { tipo: "sol", color: "#F2B92E" }, { tipo: "estrella", color: "#F97316" } ] },
  { id: "san_valentin", nombre: "San Valentín", epoca: "Febrero", opacidad: 55, piezas: [
    { tipo: "corazon", color: "#E5484D" }, { tipo: "corazon", color: "#EC6FA5" }, { tipo: "circulo", color: "#EC6FA5" }, { tipo: "corazon", color: "#F28B9B" } ] },
  { id: "otono", nombre: "Otoño", epoca: "Marzo a mayo", opacidad: 55, cae: "hoja", piezas: [
    { tipo: "hoja", color: "#D9772B" }, { tipo: "hoja", color: "#B4532A" }, { tipo: "hoja", color: "#C99A2E" }, { tipo: "circulo", color: "#B4532A" } ] },
  { id: "invierno", nombre: "Invierno", epoca: "Junio a agosto", opacidad: 50, cae: "gota", piezas: [
    { tipo: "paraguas", color: "#4C8DD9" }, { tipo: "copo", color: "#7FC4EA" }, { tipo: "gota", color: "#4C8DD9" }, { tipo: "copo", color: "#A9B8CC" } ] },
  { id: "fiestas_patrias", nombre: "Fiestas Patrias", epoca: "Septiembre", opacidad: 55, piezas: [
    { tipo: "volantin", color: "#D52B1E" }, { tipo: "estrella", color: "#E8EDF5" }, { tipo: "volantin", color: "#2563C9" }, { tipo: "estrella", color: "#D52B1E" }, { tipo: "estrella", color: "#2563C9" } ] },
  { id: "primavera", nombre: "Primavera", epoca: "Septiembre a noviembre", opacidad: 50, piezas: [
    { tipo: "flor", color: "#EC6FA5" }, { tipo: "hoja", color: "#35A66B" }, { tipo: "flor", color: "#F2B92E" }, { tipo: "flor", color: "#8B7CF6" }, { tipo: "sol", color: "#F59E0B" } ] },
  { id: "halloween", nombre: "Halloween", epoca: "Fines de octubre", opacidad: 55, piezas: [
    { tipo: "calabaza", color: "#F28C28" }, { tipo: "murcielago", color: "#8B5CF6" }, { tipo: "calabaza", color: "#E8731A" }, { tipo: "murcielago", color: "#9CA3AF" }, { tipo: "estrella", color: "#F2B92E" } ] },
];

export const OPACIDAD_MIN = 10;
export const OPACIDAD_MAX = 100;

export interface DisenoAgenda { tema: string; opacidad: number; movimiento: boolean }

export const temaPorId = (id: unknown): Tema => TEMAS.find((t) => t.id === id) || TEMAS[0];

/** Convierte lo guardado (o lo que llega del navegador) en una configuración válida. Sin datos = clásico. */
export function normalizarDiseno(v: any): DisenoAgenda {
  const t = temaPorId(v?.tema);
  const n = v?.opacidad === null || v?.opacidad === "" || v?.opacidad === undefined ? NaN : Number(v.opacidad);
  const opacidad = Number.isFinite(n) ? Math.min(OPACIDAD_MAX, Math.max(OPACIDAD_MIN, Math.round(n))) : t.opacidad;
  return { tema: t.id, opacidad, movimiento: v?.movimiento !== false };
}
