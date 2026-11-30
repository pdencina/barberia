// Shared tenant-creation logic. Used by both:
//   - POST /api/superadmin/tenants  (Nico creates a business manually, trial)
//   - POST /api/checkout/subscribe/webhook  (a business self-signs-up and pays, active)
// Extracted so both paths create a tenant the exact same way (settings, subscription,
// admin user, default branch, welcome email) instead of drifting apart.
import { createAdminSupabase } from "@/lib/supabase/server";
import { htmlBienvenidaEmpresa } from "@/lib/mail-bienvenida-empresa";

export interface ProvisionTenantInput {
  name: string;
  slug: string;
  rutEmpresa?: string | null;
  adminEmail: string;
  adminName?: string | null;
  phone?: string | null;
  address?: string | null;
  plan: string;
  maxProfessionals: number;
  maxBranches: number;
  logoUrl?: string | null;
  website?: string | null;
  socialMedia?: string | null;
  // Trial tenants (manual creation) get a trial period + status "trial".
  // Paid signups (self-serve) get status "active" and a full billing period instead.
  trialDays?: number | null;
  status: "trial" | "active";
  periodDays?: number; // for "active": how long until the subscription needs renewing
  priceClp: number;
  // Recurring subscription (Mercado Pago Preapproval) — only set for paid self-serve
  // signups, not manual trial creation.
  billingPeriod?: "monthly" | "annual";
  mpPreapprovalId?: string | null;
}

export interface ProvisionTenantResult {
  tenant: any;
  tempPassword: string;
}

export async function provisionTenant(input: ProvisionTenantInput): Promise<ProvisionTenantResult> {
  const supabase = createAdminSupabase();

  const tempPassword = Math.random().toString(36).slice(-6) + Math.random().toString(36).slice(-4).toUpperCase();

  const now = new Date();
  const periodEnd = new Date(now);
  if (input.status === "trial") {
    periodEnd.setDate(periodEnd.getDate() + (input.trialDays || 15));
  } else {
    periodEnd.setDate(periodEnd.getDate() + (input.periodDays || 30));
  }

  // El acceso se asegura ANTES de crear el negocio: si el correo ya tiene una cuenta en uso, no se crea nada a medias.
  const adminId = await asegurarAcceso(supabase, input.adminEmail, tempPassword);
  // Si el link se ocupó entre el registro y el pago, se usa el siguiente libre (el cliente ya pagó).
  const slug = await slugLibre(supabase, input.slug);

  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .insert({
      name: input.name,
      slug,
      rut_empresa: input.rutEmpresa || null,
      plan: input.plan,
      max_professionals: input.maxProfessionals,
      max_branches: input.maxBranches,
      admin_email: input.adminEmail,
      admin_name: input.adminName || input.name,
      temp_password: tempPassword,
      must_change_password: true,
      trial_ends_at: input.status === "trial" ? periodEnd.toISOString() : null,
      status: input.status,
      phone: input.phone || null,
      address: input.address || null,
      logo_url: input.logoUrl || null,
      website: input.website || null,
      social_media: input.socialMedia || null,
    })
    .select()
    .single();

  if (tenantError || !tenant) {
    throw new Error(tenantError?.message || "No se pudo crear el negocio");
  }

  await supabase.from("tenant_settings").insert({ tenant_id: tenant.id });

  const { error: subError } = await supabase.from("subscriptions").insert({
    tenant_id: tenant.id,
    plan: input.plan,
    status: input.status === "active" ? "active" : "trial",
    amount: input.priceClp,
    current_period_start: now.toISOString(),
    current_period_end: periodEnd.toISOString(),
    billing_period: input.billingPeriod || "monthly",
    payment_gateway: "mercadopago", // columna de la migracion 081 (panel Super Admin)
    mp_preapproval_id: input.mpPreapprovalId || null,
  });

  const { error: perfilError } = await supabase.from("profiles").upsert({
      id: adminId,
      email: input.adminEmail,
      name: input.adminName || input.name,
      role: "admin",
      tenant_id: tenant.id,
      active: true,
      // En un negocio de un solo profesional (Lite, Basic) el dueño es quien atiende: aparece en la agenda y ocupa el asiento.
      ...(input.maxProfessionals <= 1 ? { also_attends_clients: true, work_mode: "rental", rental_daily_rate: 0 } : {}),
  });
  // El negocio ya existe: no se lanza error (se crearía otro al reintentar), se avisa para corregirlo a mano.
  if (subError || perfilError) await avisar("Cuenta creada con problemas: revisar", `${input.name} (${input.adminEmail}): ${[subError && `suscripción: ${subError.message}`, perfilError && `acceso: ${perfilError.message}`].filter(Boolean).join(" · ")}`);

  await supabase.from("branches").insert({
    name: `${input.name} - Principal`,
    slug,
    tenant_id: tenant.id,
    phone: input.phone || null,
    address: input.address || null,
  });

  // Aviso a los super admin: negocio nuevo.
  try {
    const { notifyPlatform } = await import("@/lib/platform-alerts");
    await notifyPlatform({
      kind: "tenant_new",
      title: "Nuevo negocio registrado",
      body: `${input.name} · plan ${input.plan}${input.status === "trial" ? ` (${input.trialDays || 15} días de prueba)` : " (activo)"}`,
      url: "/dashboard/superadmin/tenants",
    });
  } catch {}

  try {
    const { getResendClient } = await import("@/lib/resend-client");
    const resend = getResendClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.re-booking.cl";
    const planLabel = input.plan.charAt(0).toUpperCase() + input.plan.slice(1);
    const trialLine = input.status === "trial"
      ? `${planLabel} (${input.trialDays || 15} días gratis)`
      : `${planLabel} (activo)`;

    // Mismo estilo que el resto de los correos de re-booking (encabezado verde con logo blanco).
    const { error: correoError } = await resend.emails.send({
      from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
      to: input.adminEmail,
      subject: `Bienvenido a re-booking — Tus datos de acceso`,
      html: htmlBienvenidaEmpresa({ adminName: input.adminName || input.name, businessName: input.name, adminEmail: input.adminEmail, tempPassword, planLine: trialLine, appUrl }),
    });
    if (correoError) throw new Error(correoError.message);
  } catch (e: any) {
    console.error("Error sending welcome email:", e);
    await avisar("No le llegó el correo de acceso", `${input.name} (${input.adminEmail}) se creó, pero el correo de bienvenida falló. Reenvíale el acceso.`);
  }

  return { tenant, tempPassword };
}

async function avisar(title: string, body: string) {
  try {
    const { notifyPlatform } = await import("@/lib/platform-alerts");
    await notifyPlatform({ kind: "payment_failed", title, body, url: "/dashboard/superadmin/tenants" });
  } catch {}
}

/** Crea el usuario de acceso. Si el correo quedó en el sistema sin pertenecer a ningún negocio, se le pone la clave nueva. */
async function asegurarAcceso(supabase: any, email: string, password: string): Promise<string> {
  const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (data?.user) return data.user.id;
  const buscado = email.trim().toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data: lista, error: e } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (e || !lista?.users?.length) break;
    const u = lista.users.find((x: any) => String(x.email || "").toLowerCase() === buscado);
    if (!u) continue;
    const { data: perfil, error: ep } = await supabase.from("profiles").select("id").eq("id", u.id).maybeSingle();
    if (ep) throw new Error(ep.message);
    if (perfil) throw new Error(`El correo ${email} ya tiene una cuenta en uso`);
    const { error: eu } = await supabase.auth.admin.updateUserById(u.id, { password, email_confirm: true });
    if (eu) throw new Error(eu.message);
    return u.id;
  }
  throw new Error(error?.message || "No se pudo crear el acceso");
}

async function slugLibre(supabase: any, base: string): Promise<string> {
  for (let n = 1; n <= 30; n++) {
    const candidato = n === 1 ? base : `${base}-${n}`;
    const { data, error } = await supabase.from("tenants").select("id").eq("slug", candidato).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return candidato;
  }
  return `${base}-${Date.now().toString(36)}`;
}
