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
