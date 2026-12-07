-- Agente en Instagram: cuenta de Instagram del negocio. Aditiva y re-ejecutable. Apagado por defecto.
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS instagram_account_id text;
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS instagram_enabled boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS agent_whatsapp_settings_instagram_uidx ON agent_whatsapp_settings (instagram_account_id) WHERE instagram_account_id IS NOT NULL;
-- Verificación: debe devolver 2 filas.
SELECT column_name FROM information_schema.columns WHERE table_name='agent_whatsapp_settings' AND column_name IN ('instagram_account_id','instagram_enabled');
