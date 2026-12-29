-- 230: Oti inteligente (IA dentro del panel). Aditiva y re-ejecutable. Apagado por defecto en todos los negocios.
-- «disponible» lo decide re-booking (super admin): sin eso ningún negocio puede gastar IA. «ia_activa» lo enciende el administrador del negocio.
CREATE TABLE IF NOT EXISTS oti_config (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  disponible boolean NOT NULL DEFAULT false,
  ia_activa boolean NOT NULL DEFAULT false,
  limite_tokens_mes integer NOT NULL DEFAULT 5000000,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE oti_config ENABLE ROW LEVEL SECURITY; -- sin políticas: solo el servidor

-- Uso por negocio y mes (contador visible y tope propio: Oti no le quita tokens al agente de WhatsApp).
CREATE TABLE IF NOT EXISTS oti_uso (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  mes text NOT NULL, -- 'YYYY-MM' hora de Chile
  preguntas integer NOT NULL DEFAULT 0,
  no_entendidas integer NOT NULL DEFAULT 0,
  tokens_entrada bigint NOT NULL DEFAULT 0,
  tokens_salida bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, mes)
);
ALTER TABLE oti_uso ENABLE ROW LEVEL SECURITY;

-- Lo que Oti propone y, con el «sí» de la persona, ejecuta. Guarda lo anterior para poder deshacer.
CREATE TABLE IF NOT EXISTS oti_acciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  rol text NOT NULL,
  herramienta text NOT NULL,
  titulo text NOT NULL,
  datos jsonb NOT NULL,
  previo jsonb,
  estado text NOT NULL DEFAULT 'pendiente', -- pendiente, en_curso, hecha, fallida, cancelada, reemplazada, deshecha
  created_at timestamptz NOT NULL DEFAULT now(),
  resuelta_at timestamptz
);
CREATE INDEX IF NOT EXISTS oti_acciones_tenant ON oti_acciones (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS oti_acciones_usuario ON oti_acciones (user_id, estado);
ALTER TABLE oti_acciones ENABLE ROW LEVEL SECURITY;

-- Lo que no entendió (la tabla ya existe en producción; aquí queda para las demás bases).
CREATE TABLE IF NOT EXISTS oti_sin_respuesta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  rol text, texto text NOT NULL, pagina text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE oti_sin_respuesta ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION sumar_uso_oti(p_tenant uuid, p_mes text, p_preguntas integer, p_no_entendidas integer, p_entrada bigint, p_salida bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO oti_uso (tenant_id, mes, preguntas, no_entendidas, tokens_entrada, tokens_salida)
  VALUES (p_tenant, p_mes, GREATEST(p_preguntas,0), GREATEST(p_no_entendidas,0), GREATEST(p_entrada,0), GREATEST(p_salida,0))
  ON CONFLICT (tenant_id, mes) DO UPDATE SET
    preguntas = oti_uso.preguntas + EXCLUDED.preguntas,
    no_entendidas = oti_uso.no_entendidas + EXCLUDED.no_entendidas,
    tokens_entrada = oti_uso.tokens_entrada + EXCLUDED.tokens_entrada,
    tokens_salida = oti_uso.tokens_salida + EXCLUDED.tokens_salida;
$$;
REVOKE ALL ON FUNCTION sumar_uso_oti(uuid, text, integer, integer, bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION sumar_uso_oti(uuid, text, integer, integer, bigint, bigint) TO service_role;

-- Solo Estudio Levels queda DISPONIBLE para probar (sigue APAGADO hasta que el administrador lo encienda).
INSERT INTO oti_config (tenant_id, disponible, ia_activa) SELECT id, true, false FROM tenants WHERE slug = 'estudiolevels' ON CONFLICT (tenant_id) DO NOTHING;

-- Verificación: tablas = 4, encendidos = 0 la primera vez.
SELECT (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('oti_config','oti_uso','oti_acciones','oti_sin_respuesta')) AS tablas,
       (SELECT count(*) FROM oti_config WHERE ia_activa) AS encendidos;
