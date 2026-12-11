-- 221 · Cliente «realmente nuevo»: identidad por teléfono normalizado (o correo), sin tocar datos existentes.
-- Aditiva y reversible (al final, cómo deshacerla). No modifica ni borra ninguna fila: solo agrega 2 columnas calculadas,
-- 2 índices y 2 funciones de solo lectura.
--
-- Regla: una persona es el mismo teléfono (últimos 9 dígitos, sin espacios ni signos) o, si no hay teléfono, el mismo correo,
-- siempre DENTRO del mismo negocio. «Realmente nuevo» = ninguna otra ficha de esa persona es anterior y ninguna cita anterior
-- (reservada, completada o cancelada, de cualquier ficha de esa persona). Las fichas con el mismo celular y OTRO nombre
-- (familiares) NO se unen, pero cuentan como «ya conocidas».

ALTER TABLE clients ADD COLUMN IF NOT EXISTS phone9 text GENERATED ALWAYS AS (
  CASE WHEN length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) >= 8
       THEN right(regexp_replace(phone, '\D', '', 'g'), 9) END
) STORED;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS email_norm text GENERATED ALWAYS AS (
  nullif(lower(btrim(coalesce(email, ''))), '')
) STORED;
CREATE INDEX IF NOT EXISTS idx_clients_tenant_phone9 ON clients (tenant_id, phone9) WHERE phone9 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_clients_tenant_email_norm ON clients (tenant_id, email_norm) WHERE email_norm IS NOT NULL;

-- De una lista de citas, las que son de una persona realmente nueva (su primera cita en el negocio).
CREATE OR REPLACE FUNCTION citas_de_cliente_nuevo(p_ids uuid[]) RETURNS SETOF uuid
LANGUAGE sql STABLE AS $$
  WITH a AS (
    SELECT ap.id, ap.client_id, ap.tenant_id, ap.date, ap.start_time FROM appointments ap WHERE ap.id = ANY(p_ids)
  ),
  f AS (
    SELECT a.id AS aid, a.tenant_id, a.date, a.start_time, c.id AS cid, c.created_at, c.phone9, c.email_norm
    FROM a JOIN clients c ON c.id = a.client_id
  ),
  grupo AS (
    SELECT f.aid, g.id AS gid, g.created_at AS gcreated
    FROM f JOIN clients g ON g.tenant_id = f.tenant_id AND (
      g.id = f.cid
      OR (f.phone9 IS NOT NULL AND g.phone9 = f.phone9)
      OR (f.phone9 IS NULL AND f.email_norm IS NOT NULL AND g.email_norm = f.email_norm))
  )
  SELECT f.aid FROM f
  WHERE NOT EXISTS (SELECT 1 FROM grupo gr WHERE gr.aid = f.aid AND gr.gid <> f.cid AND (gr.gcreated, gr.gid) < (f.created_at, f.cid))
    AND NOT EXISTS (
      SELECT 1 FROM grupo gr JOIN appointments b ON b.client_id = gr.gid AND b.id <> f.aid
      WHERE gr.aid = f.aid AND (b.date, b.start_time, b.id) < (f.date, f.start_time, f.aid))
  UNION ALL
  SELECT a.id FROM a WHERE a.client_id IS NULL;
$$;

-- Personas realmente nuevas de un negocio desde una fecha: una fila por persona (su primera ficha), con su primera cita y su origen.
CREATE OR REPLACE FUNCTION clientes_realmente_nuevos(p_tenant uuid, p_desde date) RETURNS TABLE (
  client_id uuid, nombre text, primera_cita date, heard_from text, acquisition_source text, utm_source text, utm_medium text, utm_content text
) LANGUAGE sql STABLE AS $$
  WITH base AS (
    SELECT c.id, c.name, c.created_at, c.phone9, c.email_norm, to_jsonb(c) AS j FROM clients c WHERE c.tenant_id = p_tenant
  ),
  primera AS (
    SELECT b.id AS cid, (SELECT min(ap.date) FROM appointments ap WHERE ap.client_id = b.id) AS fecha FROM base b
  )
  -- to_jsonb(c): tolera que falten columnas de migraciones más nuevas (heard_from, first_ad_attribution)
  SELECT b.id, b.name, p.fecha, b.j->>'heard_from', b.j->>'acquisition_source',
         b.j->'first_ad_attribution'->>'utm_source', b.j->'first_ad_attribution'->>'utm_medium', b.j->'first_ad_attribution'->>'utm_content'
  FROM base b JOIN primera p ON p.cid = b.id
  WHERE p.fecha >= p_desde
    AND NOT EXISTS (SELECT 1 FROM base o WHERE o.id <> b.id AND (o.created_at, o.id) < (b.created_at, b.id)
        AND ((b.phone9 IS NOT NULL AND o.phone9 = b.phone9) OR (b.phone9 IS NULL AND b.email_norm IS NOT NULL AND o.email_norm = b.email_norm)))
    AND NOT EXISTS (SELECT 1 FROM base o JOIN appointments ap2 ON ap2.client_id = o.id
        WHERE o.id <> b.id AND ap2.date < p.fecha
        AND ((b.phone9 IS NOT NULL AND o.phone9 = b.phone9) OR (b.phone9 IS NULL AND b.email_norm IS NOT NULL AND o.email_norm = b.email_norm)));
$$;

-- Verificación (debe devolver 2 filas de columnas y 2 funciones):
SELECT 'columna' AS tipo, column_name AS nombre FROM information_schema.columns WHERE table_name = 'clients' AND column_name IN ('phone9', 'email_norm')
UNION ALL
SELECT 'funcion', proname FROM pg_proc WHERE proname IN ('citas_de_cliente_nuevo', 'clientes_realmente_nuevos');

-- Para deshacer (no hace falta tocar datos):
--   DROP FUNCTION IF EXISTS citas_de_cliente_nuevo(uuid[]); DROP FUNCTION IF EXISTS clientes_realmente_nuevos(uuid, date);
--   DROP INDEX IF EXISTS idx_clients_tenant_phone9; DROP INDEX IF EXISTS idx_clients_tenant_email_norm;
--   ALTER TABLE clients DROP COLUMN IF EXISTS phone9; ALTER TABLE clients DROP COLUMN IF EXISTS email_norm;
