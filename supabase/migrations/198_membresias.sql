-- 198: Membresías para clientes finales (pago mensual o prepago de N meses).
-- Etapa 1: cada negocio arma sus planes y elige qué servicios entran.
-- Aditiva y re-ejecutable. Nada existente cambia. Apagada por defecto por negocio.

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS memberships_enabled BOOLEAN NOT NULL DEFAULT false;

-- Plan: "Essential", "Plus", etc.
CREATE TABLE IF NOT EXISTS membership_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  credits_per_month INTEGER NOT NULL DEFAULT 1 CHECK (credits_per_month > 0), -- sesiones al mes del servicio principal
  max_members INTEGER CHECK (max_members IS NULL OR max_members > 0),      -- tope de socios (piloto)
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membership_plans_tenant_idx ON membership_plans(tenant_id);

-- Servicios que entran en el plan.
--  role 'principal': gasta un crédito por sesión (ej. corte).
--  role 'extra': beneficio que acompaña; rule 'una_vez_al_mes' o 'cada_sesion'.
--  extras con el mismo choice_group se eligen uno por sesión (ej. cejas O lavado).
--  applies_to: en qué modalidad vale ('todas', 'mensual', 'prepago').
CREATE TABLE IF NOT EXISTS membership_plan_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'principal',
  rule TEXT,
  choice_group TEXT,
  applies_to TEXT NOT NULL DEFAULT 'todas',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE membership_plan_services DROP CONSTRAINT IF EXISTS membership_plan_services_role_chk;
ALTER TABLE membership_plan_services ADD CONSTRAINT membership_plan_services_role_chk CHECK (role IN ('principal', 'extra'));
ALTER TABLE membership_plan_services DROP CONSTRAINT IF EXISTS membership_plan_services_rule_chk;
ALTER TABLE membership_plan_services ADD CONSTRAINT membership_plan_services_rule_chk CHECK (rule IS NULL OR rule IN ('una_vez_al_mes', 'cada_sesion'));
ALTER TABLE membership_plan_services DROP CONSTRAINT IF EXISTS membership_plan_services_applies_chk;
ALTER TABLE membership_plan_services ADD CONSTRAINT membership_plan_services_applies_chk CHECK (applies_to IN ('todas', 'mensual', 'prepago'));
CREATE INDEX IF NOT EXISTS membership_plan_services_plan_idx ON membership_plan_services(plan_id);

-- Modalidades de pago del plan: mensual automático o prepago de N meses.
CREATE TABLE IF NOT EXISTS membership_plan_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  months INTEGER NOT NULL DEFAULT 1 CHECK (months > 0),
  price NUMERIC(12,0) NOT NULL CHECK (price >= 0), -- total a cobrar (por mes si 'mensual'; total si 'prepago')
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE membership_plan_prices DROP CONSTRAINT IF EXISTS membership_plan_prices_kind_chk;
ALTER TABLE membership_plan_prices ADD CONSTRAINT membership_plan_prices_kind_chk CHECK (kind IN ('mensual', 'prepago'));
CREATE INDEX IF NOT EXISTS membership_plan_prices_plan_idx ON membership_plan_prices(plan_id);

-- Solo se accede por las rutas del servidor (llave de servicio). Sin políticas = cerrado para el navegador.
ALTER TABLE membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_plan_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_plan_prices ENABLE ROW LEVEL SECURITY;

-- Verificación: deben salir 3 tablas y la columna.
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_name IN ('membership_plans', 'membership_plan_services', 'membership_plan_prices')) AS tablas_3,
  (SELECT count(*) FROM information_schema.columns WHERE table_name = 'tenants' AND column_name = 'memberships_enabled') AS columna_1;
