-- 204: cada negocio conecta su propio WhatsApp («Conectar WhatsApp» de Meta). Aditiva y re-ejecutable.
-- access_token_cifrado: permiso de Meta del negocio, cifrado con SECRET_BOX_KEY (nunca en claro). NULL = token de siempre.
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS access_token_cifrado text;
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS waba_id text;
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS conectado_at timestamptz;
-- Verificación
SELECT count(*) AS columnas FROM information_schema.columns
WHERE table_name = 'agent_whatsapp_settings' AND column_name IN ('access_token_cifrado', 'waba_id', 'conectado_at');
