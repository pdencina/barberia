// Datos del negocio que necesita todo el panel (plan, módulos, tema). Los usan /api/tenant/info y el panel al abrir, para no hacer esperar a cada pantalla.
// Quien llama ya validó que el usuario puede ver ese negocio.
import { esAsistente } from "@/lib/asistente-whatsapp";
import { type AppTheme, isAppTheme } from "@/lib/themes";

export interface InfoNegocio { tenant: any; features: string[]; userTheme: AppTheme | null }

export async function leerInfoNegocio(supabase: any, tenantId: string, userId: string | null): Promise<InfoNegocio | null> {
  // Se piden a la vez: esta respuesta frena a casi todas las pantallas al entrar.
  const [{ data: tenant }, addon, userTheme] = await Promise.all([
    supabase
      .from("tenants")
      .select("id, name, slug, plan, status, max_professionals, max_branches, trial_ends_at, theme, onboarding_completed, onboarding_step")
      .eq("id", tenantId)
      .single(),
    supabase.from("tenants").select("whatsapp_addon").eq("id", tenantId).maybeSingle(),
    leerTemaPropio(supabase, userId),
  ]);
  if (!tenant) return null;
  // Complemento de agente WhatsApp comprado (migración 194). Sin la columna, no hay complemento.
  tenant.agente_complemento = !addon.error && esAsistente(addon.data?.whatsapp_addon);

  const { data: planConfig } = await supabase.from("plan_limits").select("features").eq("plan", tenant.plan).single();
  // plan_limits.features es JSONB: supabase-js lo devuelve ya como array. Se aceptan ambas formas (array o string JSON) y nunca se lanza.
  const raw: unknown = planConfig?.features;
  let features: string[] = [];
  if (Array.isArray(raw)) features = raw as string[];
  else if (typeof raw === "string") {
    try { const p = JSON.parse(raw); if (Array.isArray(p)) features = p; } catch { features = []; }
  }
  return { tenant, features, userTheme };
}

// Tema propio del usuario (migracion 086). Si la columna aun no existe en la base o falla
// la consulta, se ignora y se usa el tema del negocio: nunca debe romper la carga.
async function leerTemaPropio(supabase: any, userId: string | null): Promise<AppTheme | null> {
  if (!userId) return null;
  try {
    const { data, error } = await supabase.from("profiles").select("theme").eq("id", userId).single();
    return !error && isAppTheme(data?.theme) ? data.theme : null;
  } catch {
    return null;
  }
}
