-- Preguntas que Oti no supo responder (para saber qué piden los negocios y mejorarlo).
-- Solo guarda el texto de la pregunta, el negocio y el rol: sin nombre ni correo de la persona. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS oti_sin_respuesta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  rol text,
  texto text NOT NULL,
  pagina text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS oti_sin_respuesta_fecha_idx ON oti_sin_respuesta (created_at DESC);
ALTER TABLE oti_sin_respuesta ENABLE ROW LEVEL SECURITY;  -- solo el servidor la usa

-- Verificación: debe devolver 1 fila.
SELECT count(*) AS tabla_existe FROM information_schema.tables WHERE table_name = 'oti_sin_respuesta';
