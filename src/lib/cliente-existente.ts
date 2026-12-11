// Antes de crear una ficha de cliente se busca si la persona ya existe, con la misma regla con la que se unificaron
// las fichas repetidas: mismo TELÉFONO o mismo CORREO **y** mismo primer nombre (3 primeras letras, sin tildes).
// Así «+56966151692» = «966151692», pero dos familiares que comparten celular siguen siendo personas distintas.

export const claveNombre = (n: unknown): string =>
  String(n ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/)[0].slice(0, 3);

/** Últimos 9 dígitos, o "" si no alcanza para ser un teléfono. */
export const telefono9 = (p: unknown): string => {
  const d = String(p ?? "").replace(/\D/g, "");
  return d.length >= 8 ? d.slice(-9) : "";
};

export interface DatosCliente { name?: string | null; phone?: string | null; email?: string | null }

export function esLaMismaPersona(ficha: DatosCliente, nuevo: DatosCliente): boolean {
  const nombre = claveNombre(nuevo.name);
  if (!nombre || claveNombre(ficha.name) !== nombre) return false;
  const tel = telefono9(nuevo.phone);
  const correo = String(nuevo.email ?? "").trim().toLowerCase();
  return (!!tel && telefono9(ficha.phone) === tel) || (!!correo && String(ficha.email ?? "").trim().toLowerCase() === correo);
}

/** Fichas del negocio con ese teléfono (o, sin teléfono, ese correo), de cualquier nombre. Usa las columnas calculadas phone9/email_norm
 *  (migración 221), que ignoran espacios y signos; sin la migración cae a la comparación de antes. */
export async function fichasPorContacto(sb: any, tenantId: string | null, nuevo: DatosCliente, limite = 25): Promise<any[]> {
  if (!tenantId) return [];
  const tel = telefono9(nuevo.phone);
  const correo = String(nuevo.email ?? "").trim().toLowerCase();
  if (!tel && !correo) return [];
  const base = () => sb.from("clients").select("*").eq("tenant_id", tenantId).order("created_at", { ascending: true }).limit(limite);
  const consultas: PromiseLike<any>[] = [];
  if (tel) consultas.push(base().eq("phone9", tel));
  if (correo) consultas.push(base().eq("email_norm", correo));
  const res: any[] = await Promise.all(consultas);
  if (res.some((r) => r.error)) {
    // Sin la migración 221: comparación por los últimos 8 dígitos / correo, como antes.
    const viejas: PromiseLike<any>[] = [];
    const b2 = () => sb.from("clients").select("*").eq("tenant_id", tenantId).order("created_at", { ascending: true }).limit(limite);
    if (tel) viejas.push(b2().ilike("phone", `%${tel.slice(-8)}`));
    if (correo) viejas.push(b2().ilike("email", correo.replace(/[\\%_]/g, "\\$&")));
    const filas = (await Promise.all(viejas)).flatMap((r: any) => r.data || []);
    return filas.filter((f: any, i: number, l: any[]) => l.findIndex((x) => x.id === f.id) === i && ((tel && telefono9(f.phone) === tel) || (correo && String(f.email ?? "").trim().toLowerCase() === correo)));
  }
  return res.flatMap((r) => r.data || []).filter((f: any, i: number, l: any[]) => l.findIndex((x) => x.id === f.id) === i);
}

/** ¿Esta persona ya es conocida en el negocio? Cualquier ficha con su teléfono (o correo, si no hay teléfono), aunque tenga otro nombre. */
export async function personaConocida(sb: any, tenantId: string | null, datos: DatosCliente): Promise<boolean> {
  const tel = telefono9(datos.phone);
  const fichas = await fichasPorContacto(sb, tenantId, tel ? { phone: datos.phone } : { email: datos.email }, 1);
  return fichas.length > 0;
}

/** La ficha existente (la más antigua) de esa persona en el negocio, o null. */
export async function buscarClienteExistente(sb: any, tenantId: string | null, nuevo: DatosCliente): Promise<any | null> {
  const filas = await fichasPorContacto(sb, tenantId, nuevo);
  return filas.filter((f) => esLaMismaPersona(f, nuevo)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0] || null;
}
