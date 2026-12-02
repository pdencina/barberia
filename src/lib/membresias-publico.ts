// Lectura pública de membresías (página de venta). Solo datos que el cliente puede ver.
export async function negocioPorSlug(sb: any, slug: string | null) {
  if (!slug) return null;
  const { data } = await sb.from("tenants").select("id, name, slug, logo_url, memberships_enabled").eq("slug", slug).eq("active", true).maybeSingle();
  return data || null;
}

export async function planesPublicos(sb: any, tenantId: string) {
  const { data, error } = await sb
    .from("membership_plans")
    .select("id, name, description, credits_per_month, max_members, settings, servicios:membership_plan_services(service_id, role, quantity, rule, choice_group, applies_to), precios:membership_plan_prices(kind, months, price, active)")
    .eq("tenant_id", tenantId).eq("active", true).order("sort_order").order("created_at");
  if (error) return { planes: [], error };
  const ids = Array.from(new Set((data || []).flatMap((p: any) => (p.servicios || []).map((s: any) => s.service_id))));
  const { data: svcs } = ids.length ? await sb.from("services").select("id, name, price").in("id", ids) : { data: [] };
  const nombre = new Map((svcs || []).map((s: any) => [s.id, s]));
  const prodIds = Array.from(new Set((data || []).flatMap((p: any) => (p.settings?.consumibles || []).map((c: any) => c.product_id))));
  const { data: prods } = prodIds.length ? await sb.from("products").select("id, name, price").in("id", prodIds) : { data: [] };
  const prod = new Map((prods || []).map((x: any) => [x.id, x]));
  const { data: socios } = await sb.from("membership_members").select("plan_id").eq("tenant_id", tenantId).in("status", ["active", "past_due", "pending"]);
  const cuenta = new Map<string, number>();
  for (const s of socios || []) cuenta.set(s.plan_id, (cuenta.get(s.plan_id) || 0) + 1);
  return {
    planes: (data || []).map((p: any) => ({
      ...p,
      precios: (p.precios || []).filter((x: any) => x.active !== false),
      servicios: (p.servicios || []).map((s: any) => ({ ...s, name: (nombre.get(s.service_id) as any)?.name || "Servicio", price: Number((nombre.get(s.service_id) as any)?.price) || 0 })),
      settings: { ...(p.settings || {}), consumibles: (p.settings?.consumibles || []).map((c: any) => ({ ...c, name: (prod.get(c.product_id) as any)?.name || "Producto", price: Number((prod.get(c.product_id) as any)?.price) || 0 })) },
      agotado: !!p.max_members && (cuenta.get(p.id) || 0) >= p.max_members,
    })),
  };
}
