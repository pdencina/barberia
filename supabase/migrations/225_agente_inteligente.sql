-- 225: interruptor "Agente inteligente" por negocio (apagado por defecto). Aditiva y re-ejecutable.
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS cerebro boolean NOT NULL DEFAULT false;
-- Verificación: debe salir 1 fila.
SELECT column_name, column_default FROM information_schema.columns WHERE table_name = 'agent_whatsapp_settings' AND column_name = 'cerebro';
