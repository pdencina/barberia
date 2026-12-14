-- FUSIÓN DE FICHAS DUPLICADAS (NO es una migración: no corre sola; se ejecuta a mano con OK de Nico).
-- Crear las tablas de respaldo y las funciones NO cambia ningún dato.
--   select * from fusionar_duplicados('<tenant>');                -- SIMULACIÓN (por defecto)
--   select * from fusionar_duplicados('<tenant>', 'lote1', true); -- EJECUTA (respalda antes)
--   select * from deshacer_fusion('lote1');                       -- VUELVE ATRÁS
-- p_excluir: fichas sobrantes que NO se deben unir (ids de la columna «sobrante» de la simulación).
-- Duplicado = mismo negocio + mismo phone9 + mismas 3 primeras letras del nombre. Se conserva la ficha más antigua.

CREATE TABLE IF NOT EXISTS fusion_clientes_bak_fichas (lote text, client_id uuid, ficha jsonb, fusionada_en uuid, creado timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS fusion_clientes_bak_refs (lote text, tabla text, fila_id text, client_id_antes uuid, client_id_despues uuid, creado timestamptz DEFAULT now());
ALTER TABLE fusion_clientes_bak_fichas ENABLE ROW LEVEL SECURITY;
ALTER TABLE fusion_clientes_bak_refs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fusion_clientes_bak_fichas, fusion_clientes_bak_refs FROM anon, authenticated;

DROP FUNCTION IF EXISTS fusionar_duplicados(uuid, text, boolean);
CREATE OR REPLACE FUNCTION fusionar_duplicados(p_tenant uuid, p_lote text DEFAULT NULL, p_ejecutar boolean DEFAULT false, p_excluir uuid[] DEFAULT '{}'::uuid[])
RETURNS TABLE (conservar uuid, sobrante uuid, nombre text, tel text, referencias int, ejecutado boolean)
LANGUAGE plpgsql AS $$
DECLARE r record; t text; n int; js jsonb; col text;
  tablas text[] := ARRAY['appointments','transactions','booking_metrics','loyalty_points','reviews','kiosk_links','kiosk_payments','membership_members','client_notes','client_photos','client_documents'];
  rellenar text[] := ARRAY['email','rut','notes','heard_from','first_ad_attribution','acquisition_source','acquisition_detail','marketing_consent','marketing_consent_at'];
BEGIN
  IF p_ejecutar AND p_lote IS NULL THEN RAISE EXCEPTION 'Para ejecutar hay que dar un nombre de lote (p_lote)'; END IF;
  IF p_ejecutar AND EXISTS (SELECT 1 FROM fusion_clientes_bak_fichas b WHERE b.lote = p_lote) THEN RAISE EXCEPTION 'El lote % ya se usó', p_lote; END IF;
  FOR r IN
    SELECT c.id AS sob, g.keep, c.name AS nom, c.phone9 AS p9
    FROM clients c JOIN (
      SELECT tenant_id, phone9, left(translate(lower(btrim(coalesce(name,''))),'áéíóúü','aeiouu'),3) AS n3, (array_agg(id ORDER BY created_at, id))[1] AS keep
      FROM clients WHERE tenant_id = p_tenant AND phone9 IS NOT NULL AND btrim(coalesce(name,'')) <> ''
      GROUP BY 1,2,3 HAVING count(*) > 1) g
      ON g.tenant_id = c.tenant_id AND g.phone9 = c.phone9 AND g.n3 = left(translate(lower(btrim(coalesce(c.name,''))),'áéíóúü','aeiouu'),3)
    WHERE c.id <> g.keep AND c.id <> ALL (p_excluir) ORDER BY c.phone9, c.created_at
  LOOP
    referencias := 0;
    FOREACH t IN ARRAY tablas LOOP
      IF to_regclass(t) IS NULL OR NOT EXISTS (SELECT 1 FROM information_schema.columns i WHERE i.table_name = t AND i.column_name = 'client_id' AND i.table_schema = 'public') THEN CONTINUE; END IF;
      IF p_ejecutar THEN
        EXECUTE format('INSERT INTO fusion_clientes_bak_refs (lote, tabla, fila_id, client_id_antes, client_id_despues) SELECT $1, $2, %I::text, client_id, $3 FROM %I WHERE client_id = $4', CASE WHEN t = 'kiosk_links' THEN 'token' ELSE 'id' END, t) USING p_lote, t, r.keep, r.sob;
        GET DIAGNOSTICS n = ROW_COUNT;
        EXECUTE format('UPDATE %I SET client_id = $1 WHERE client_id = $2', t) USING r.keep, r.sob;
      ELSE
        EXECUTE format('SELECT count(*) FROM %I WHERE client_id = $1', t) INTO STRICT n USING r.sob;
      END IF;
      referencias := referencias + n;
    END LOOP;
    IF p_ejecutar THEN
      -- foto de la ficha conservada (una vez por lote) y de la sobrante
      INSERT INTO fusion_clientes_bak_fichas (lote, client_id, ficha, fusionada_en)
        SELECT p_lote, k.id, to_jsonb(k), NULL FROM clients k WHERE k.id = r.keep
        AND NOT EXISTS (SELECT 1 FROM fusion_clientes_bak_fichas b WHERE b.lote = p_lote AND b.client_id = r.keep AND b.fusionada_en IS NULL);
      SELECT to_jsonb(c) INTO js FROM clients c WHERE c.id = r.sob;
      INSERT INTO fusion_clientes_bak_fichas (lote, client_id, ficha, fusionada_en) VALUES (p_lote, r.sob, js, r.keep);
      -- completar la conservada solo donde está vacía
      FOREACH col IN ARRAY rellenar LOOP
        IF nullif(btrim(js->>col), '') IS NOT NULL THEN
          EXECUTE format('UPDATE clients SET %I = (jsonb_populate_record(NULL::clients, $1)).%I WHERE id = $2 AND nullif(btrim(to_jsonb(clients)->>%L), %L) IS NULL', col, col, col, '') USING js, r.keep;
        END IF;
      END LOOP;
      -- los puntos se suman; «no contactar» se hereda
      IF js ? 'loyalty_points' THEN UPDATE clients SET loyalty_points = coalesce(loyalty_points, 0) + coalesce((js->>'loyalty_points')::int, 0) WHERE id = r.keep; END IF;
      IF js->>'do_not_contact' = 'true' THEN EXECUTE 'UPDATE clients SET do_not_contact = true WHERE id = $1' USING r.keep; END IF;
      DELETE FROM clients WHERE id = r.sob;
    END IF;
    conservar := r.keep; sobrante := r.sob; nombre := r.nom; tel := '****' || right(r.p9, 4); ejecutado := p_ejecutar;
    RETURN NEXT;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION deshacer_fusion(p_lote text) RETURNS TABLE (fichas_restauradas int, referencias_devueltas int)
LANGUAGE plpgsql AS $$
DECLARE f record; rr record; cols text; col text; nf int := 0; nr int := 0; k int;
  rellenar text[] := ARRAY['email','rut','notes','heard_from','first_ad_attribution','acquisition_source','acquisition_detail','marketing_consent','marketing_consent_at','do_not_contact'];
BEGIN
  SELECT string_agg(quote_ident(column_name), ',') INTO cols FROM information_schema.columns WHERE table_schema='public' AND table_name='clients' AND is_generated = 'NEVER';
  FOR f IN SELECT * FROM fusion_clientes_bak_fichas WHERE lote = p_lote AND fusionada_en IS NOT NULL LOOP
    EXECUTE format('INSERT INTO clients (%s) SELECT %s FROM jsonb_populate_record(NULL::clients, $1) ON CONFLICT (id) DO NOTHING', cols, cols) USING f.ficha;
    nf := nf + 1;
  END LOOP;
  -- devolver la ficha conservada a como estaba
  FOR f IN SELECT * FROM fusion_clientes_bak_fichas WHERE lote = p_lote AND fusionada_en IS NULL LOOP
    FOREACH col IN ARRAY rellenar LOOP
      IF f.ficha ? col THEN EXECUTE format('UPDATE clients SET %I = (jsonb_populate_record(NULL::clients, $1)).%I WHERE id = $2', col, col) USING f.ficha, f.client_id; END IF;
    END LOOP;
    IF f.ficha ? 'loyalty_points' THEN
      UPDATE clients SET loyalty_points = coalesce(loyalty_points, 0) - coalesce((SELECT sum((b.ficha->>'loyalty_points')::int) FROM fusion_clientes_bak_fichas b WHERE b.lote = p_lote AND b.fusionada_en = f.client_id), 0) WHERE id = f.client_id;
    END IF;
  END LOOP;
  FOR rr IN SELECT * FROM fusion_clientes_bak_refs WHERE lote = p_lote LOOP
    EXECUTE format('UPDATE %I SET client_id = $1 WHERE %I::text = $2', rr.tabla, CASE WHEN rr.tabla = 'kiosk_links' THEN 'token' ELSE 'id' END) USING rr.client_id_antes, rr.fila_id;
    GET DIAGNOSTICS k = ROW_COUNT; nr := nr + k;
  END LOOP;
  fichas_restauradas := nf; referencias_devueltas := nr; RETURN NEXT;
END $$;

REVOKE EXECUTE ON FUNCTION fusionar_duplicados(uuid, text, boolean, uuid[]), deshacer_fusion(text) FROM PUBLIC, anon, authenticated;
