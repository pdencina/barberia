-- ANÁLISIS DE FICHAS DUPLICADAS (SOLO LECTURA: ningún UPDATE, DELETE ni INSERT en este archivo).
-- Duplicado = mismo negocio + mismo teléfono normalizado (9 dígitos) + mismas 3 primeras letras del primer nombre (sin tildes).
-- Mismo teléfono con OTRO nombre (familiares) NO es duplicado: no se unen. Ver docs/limpieza-duplicados-clientes.md.

-- 1) Resumen por negocio
WITH c AS (
  SELECT id, tenant_id, name, created_at, phone9, left(translate(lower(btrim(coalesce(name, ''))), 'áéíóúü', 'aeiouu'), 3) AS n3 FROM clients
), g AS (
  SELECT tenant_id, phone9, n3, count(*) AS fichas FROM c WHERE phone9 IS NOT NULL AND n3 <> '' GROUP BY 1, 2, 3 HAVING count(*) > 1
)
SELECT (SELECT slug FROM tenants t WHERE t.id = g.tenant_id) AS negocio, count(*) AS grupos, sum(fichas - 1) AS fichas_sobrantes FROM g GROUP BY g.tenant_id ORDER BY 3 DESC;

-- 2) Plan de fusión: la ficha que se CONSERVA es la más antigua; el resto se fusiona en ella.
--    citas / ventas / puntos / reseñas… que cada ficha sobrante tiene hoy (lo que se movería).
WITH c AS (
  SELECT id, tenant_id, name, phone, email, created_at, phone9, left(translate(lower(btrim(coalesce(name, ''))), 'áéíóúü', 'aeiouu'), 3) AS n3 FROM clients
), g AS (
  SELECT tenant_id, phone9, n3, (array_agg(id ORDER BY created_at, id))[1] AS conservar
  FROM c WHERE phone9 IS NOT NULL AND n3 <> '' GROUP BY 1, 2, 3 HAVING count(*) > 1
)
SELECT (SELECT slug FROM tenants t WHERE t.id = c.tenant_id) AS negocio,
       c.id AS ficha, g.conservar AS se_fusiona_en, c.name, '+56 9 ****' || right(c.phone9, 4) AS tel, c.created_at::date AS creada,
       (SELECT count(*) FROM appointments a WHERE a.client_id = c.id) AS citas,
       (SELECT count(*) FROM transactions x WHERE x.client_id = c.id) AS ventas,
       (SELECT count(*) FROM loyalty_points l WHERE l.client_id = c.id) AS puntos,
       (SELECT count(*) FROM reviews r WHERE r.client_id = c.id) AS resenas
FROM c JOIN g ON g.tenant_id = c.tenant_id AND g.phone9 = c.phone9 AND g.n3 = c.n3
WHERE c.id <> g.conservar
ORDER BY negocio, c.phone9, c.created_at;

-- 3) Familiares / mismo celular con otro nombre (NO se fusionan; solo se cuentan como «ya conocidos»)
SELECT (SELECT slug FROM tenants t WHERE t.id = c.tenant_id) AS negocio, count(DISTINCT c.phone9) AS celulares_compartidos, count(*) AS fichas
FROM clients c
WHERE c.phone9 IS NOT NULL AND EXISTS (
  SELECT 1 FROM clients o WHERE o.tenant_id = c.tenant_id AND o.phone9 = c.phone9 AND o.id <> c.id
    AND left(translate(lower(btrim(coalesce(o.name, ''))), 'áéíóúü', 'aeiouu'), 3) <> left(translate(lower(btrim(coalesce(c.name, ''))), 'áéíóúü', 'aeiouu'), 3))
GROUP BY c.tenant_id ORDER BY 3 DESC;
