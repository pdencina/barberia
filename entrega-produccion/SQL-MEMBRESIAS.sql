-- Membresías (198-201). Aditivo y re-ejecutable. Correr antes de desplegar el código.

-- ===== 198 =====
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

-- ===== 199 =====
-- 199: Membresías, ajustes del plan (cantidad por servicio y reglas en un solo campo).
-- Aditiva y re-ejecutable.
ALTER TABLE membership_plan_services ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1;
ALTER TABLE membership_plan_services DROP CONSTRAINT IF EXISTS membership_plan_services_qty_chk;
ALTER TABLE membership_plan_services ADD CONSTRAINT membership_plan_services_qty_chk CHECK (quantity BETWEEN 1 AND 60);
-- settings: tipo (individual/familiar/mixto), personas, rangos de fecha, días y horario, profesionales,
-- cuándo se reserva, política de mover la hora y términos y condiciones.
ALTER TABLE membership_plans ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Verificación: debe salir 2.
SELECT count(*) AS columnas_2 FROM information_schema.columns
WHERE (table_name = 'membership_plan_services' AND column_name = 'quantity') OR (table_name = 'membership_plans' AND column_name = 'settings');

-- ===== 200 =====
-- 200: Membresías, socios y pagos. Aditiva y re-ejecutable.
-- Un socio = un cliente que compró un plan. El cobro va a la cuenta de Mercado Pago DEL NEGOCIO.
CREATE TABLE IF NOT EXISTS membership_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT,
  member_code TEXT NOT NULL,                 -- código de cliente para reservar sus citas
  price_kind TEXT NOT NULL,                  -- 'mensual' | 'prepago'
  months INTEGER NOT NULL DEFAULT 1,
  price NUMERIC(12,0) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',    -- pending | active | past_due | cancelled | expired
  mp_preapproval_id TEXT,
  plan_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb, -- el plan tal como estaba al comprar (si el negocio lo cambia después, el socio mantiene lo suyo)
  terms_accepted_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,
  min_until TIMESTAMPTZ,                     -- permanencia mínima
  cancelled_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE membership_members DROP CONSTRAINT IF EXISTS membership_members_status_chk;
ALTER TABLE membership_members ADD CONSTRAINT membership_members_status_chk CHECK (status IN ('pending', 'active', 'past_due', 'cancelled', 'expired'));
ALTER TABLE membership_members DROP CONSTRAINT IF EXISTS membership_members_kind_chk;
ALTER TABLE membership_members ADD CONSTRAINT membership_members_kind_chk CHECK (price_kind IN ('mensual', 'prepago'));
CREATE UNIQUE INDEX IF NOT EXISTS membership_members_code_uq ON membership_members(tenant_id, member_code);
CREATE INDEX IF NOT EXISTS membership_members_tenant_idx ON membership_members(tenant_id, status);
CREATE INDEX IF NOT EXISTS membership_members_plan_idx ON membership_members(plan_id);

CREATE TABLE IF NOT EXISTS membership_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES membership_members(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  mp_payment_id TEXT NOT NULL,
  amount NUMERIC(12,0) NOT NULL,
  status TEXT NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS membership_payments_mp_uq ON membership_payments(mp_payment_id);
CREATE INDEX IF NOT EXISTS membership_payments_member_idx ON membership_payments(member_id);

ALTER TABLE membership_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_payments ENABLE ROW LEVEL SECURITY;

-- Verificación: debe salir 2.
SELECT count(*) AS tablas_2 FROM information_schema.tables WHERE table_name IN ('membership_members', 'membership_payments');

-- ===== 201 =====
-- 201: Membresías, citas de socios (uso de sesiones) y aviso para agendar. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS membership_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES membership_members(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ,              -- período pagado al que se descuenta la sesión
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS membership_bookings_appt_uq ON membership_bookings(appointment_id);
CREATE INDEX IF NOT EXISTS membership_bookings_member_idx ON membership_bookings(member_id);
ALTER TABLE membership_bookings ENABLE ROW LEVEL SECURITY;

-- Fecha de la visita por la que ya se mandó el correo para agendar la siguiente (no repetir).
ALTER TABLE membership_members ADD COLUMN IF NOT EXISTS reminder_for_visit DATE;
-- Intentos fallidos de código (freno contra adivinar).
ALTER TABLE membership_members ADD COLUMN IF NOT EXISTS code_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE membership_members ADD COLUMN IF NOT EXISTS code_locked_until TIMESTAMPTZ;

-- Verificación: debe salir 1 y 3.
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_name = 'membership_bookings') AS tabla_1,
  (SELECT count(*) FROM information_schema.columns WHERE table_name = 'membership_members' AND column_name IN ('reminder_for_visit', 'code_failures', 'code_locked_until')) AS columnas_3;

-- Verificación: deben salir 6 tablas y la columna
select table_name from information_schema.tables where table_schema='public' and table_name like 'membership%' union all select 'tenants.'||column_name from information_schema.columns where table_name='tenants' and column_name='memberships_enabled';
