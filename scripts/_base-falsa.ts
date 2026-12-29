// Base de datos en memoria con la forma del cliente de Supabase que usan las rutas. Solo para pruebas: sin red, sin llaves, sin datos reales.
import { randomUUID } from "node:crypto";
export type Tablas = Record<string, any[]>;
export function baseFalsa(t: Tablas, faltan: string[] = []) {
  const tabla = (n: string) => (t[n] ||= []);
  const num = (v: any) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(v) ? v : v + "Z") : v);
  const embeber = (n: string, f: any) => {
    if (n !== "appointments") return { ...f };
    const s = tabla("appointment_services").filter((x) => x.appointment_id === f.id).map((x) => ({ ...x, service: tabla("services").find((y) => y.id === x.service_id) ?? null }));
    return { ...f, client: tabla("clients").find((x) => x.id === f.client_id) ?? null, barber: tabla("profiles").find((x) => x.id === f.barber_id) ?? null, services: s };
  };
  class Q {
    f: ((r: any) => boolean)[] = []; op = "select"; v: any; ord: [string, boolean][] = []; lim = Infinity; ini = 0; modo = ""; head = false; ops: any = {};
    constructor(public n: string) {}
    select(_c?: string, o?: any) { if (o?.head) this.head = true; return this; }
    insert(v: any) { this.op = "insert"; this.v = v; return this; }
    update(v: any) { this.op = "update"; this.v = v; return this; }
    upsert(v: any, o?: any) { this.op = "upsert"; this.v = v; this.ops = o || {}; return this; }
    delete() { this.op = "delete"; return this; }
    eq(k: string, x: any) { this.f.push((r) => num(r[k]) === num(x)); return this; }
    neq(k: string, x: any) { this.f.push((r) => r[k] !== x); return this; }
    in(k: string, x: any[]) { this.f.push((r) => x.includes(r[k])); return this; }
    is(k: string, x: any) { this.f.push((r) => (r[k] ?? null) === x); return this; }
    not(k: string, _o: string, x: any) { this.f.push((r) => (r[k] ?? null) !== x); return this; }
    gt(k: string, x: any) { this.f.push((r) => r[k] != null && num(r[k]) > num(x)); return this; }
    gte(k: string, x: any) { this.f.push((r) => r[k] != null && num(r[k]) >= num(x)); return this; }
    lt(k: string, x: any) { this.f.push((r) => r[k] != null && num(r[k]) < num(x)); return this; }
    lte(k: string, x: any) { this.f.push((r) => r[k] != null && num(r[k]) <= num(x)); return this; }
    ilike(k: string, p: string) { const re = new RegExp("^" + p.replace(/[.*+?^${}()|[\]]/g, "\\$&").replace(/%/g, "[\\s\\S]*").replace(/_/g, "[\\s\\S]") + "$", "i"); this.f.push((r) => re.test(String(r[k] ?? ""))); return this; }
    or() { return this; }
    order(k: string, o?: any) { this.ord.push([k, o?.ascending !== false]); return this; }
    limit(n: number) { this.lim = n; return this; }
    range(a: number, b: number) { this.ini = a; this.lim = b - a + 1; return this; }
    single() { this.modo = "single"; return this; }
    maybeSingle() { this.modo = "maybe"; return this; }
    correr(): any {
      if (faltan.includes(this.n)) return { data: null, error: { code: "42P01", message: `relation "${this.n}" does not exist` } };
      const T = tabla(this.n); let filas: any[];
      if (this.op === "insert" || this.op === "upsert") {
        filas = (Array.isArray(this.v) ? this.v : [this.v]).map((x) => {
          const claves = String(this.ops.onConflict || "id").split(","), ya = this.op === "upsert" && T.find((r) => claves.every((k) => x[k] !== undefined && r[k] === x[k]));
          if (ya) { if (!this.ops.ignoreDuplicates) Object.assign(ya, x); return ya; }
          const r = { id: randomUUID(), created_at: new Date().toISOString(), ...(this.n === "oti_acciones" ? { estado: "pendiente" } : {}), ...x }; T.push(r); return r;
        });
      } else {
        filas = T.filter((r) => this.f.every((g) => g(r)));
        if (this.op === "update") filas.forEach((r) => Object.assign(r, this.v));
        if (this.op === "delete") t[this.n] = T.filter((r) => !filas.includes(r));
      }
      filas = filas.map((r) => embeber(this.n, r));
      for (const [k, asc] of [...this.ord].reverse()) filas.sort((a, b) => (num(a[k]) < num(b[k]) ? -1 : num(a[k]) > num(b[k]) ? 1 : 0) * (asc ? 1 : -1));
      const count = filas.length; filas = filas.slice(this.ini, this.ini + this.lim);
      if (this.modo) return filas.length === 1 || (this.modo === "maybe" && !filas.length) ? { data: filas[0] ?? null, error: null } : { data: null, error: { code: "PGRST116", message: "0 o varias filas" } };
      return { data: this.head ? null : filas, error: null, count };
    }
    then(a: any, b?: any) { return Promise.resolve().then(() => this.correr()).then(a, b); }
  }
  return {
    from: (n: string) => new Q(n),
    rpc: async (n: string, p: any) => {
      if (n !== "sumar_uso_oti" || faltan.includes("oti_uso")) return { data: null, error: { message: "no existe" } };
      const T = tabla("oti_uso"); let r = T.find((x) => x.tenant_id === p.p_tenant && x.mes === p.p_mes);
      if (!r) T.push((r = { tenant_id: p.p_tenant, mes: p.p_mes, preguntas: 0, no_entendidas: 0, tokens_entrada: 0, tokens_salida: 0 }));
      r.preguntas += p.p_preguntas; r.no_entendidas += p.p_no_entendidas; r.tokens_entrada += p.p_entrada; r.tokens_salida += p.p_salida;
      return { data: null, error: null };
    },
  };
}
