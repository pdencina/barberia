-- 203: botones propios del menú del agente (máx. 3). NULL = menú de siempre. Aditiva y re-ejecutable.
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS botones_menu jsonb;
-- Verificación
SELECT count(*) AS columna FROM information_schema.columns WHERE table_name = 'agent_whatsapp_settings' AND column_name = 'botones_menu';
