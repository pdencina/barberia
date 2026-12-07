-- Bandeja de mensajes: canal (WhatsApp o Instagram), usuario visible y el identificador para poder responder. Aditiva y re-ejecutable.
ALTER TABLE agent_chats ADD COLUMN IF NOT EXISTS canal text NOT NULL DEFAULT 'whatsapp';
ALTER TABLE agent_chats ADD COLUMN IF NOT EXISTS usuario text;
ALTER TABLE agent_chats ADD COLUMN IF NOT EXISTS contacto_id text;
ALTER TABLE agent_chats DROP CONSTRAINT IF EXISTS agent_chats_canal_check;
ALTER TABLE agent_chats ADD CONSTRAINT agent_chats_canal_check CHECK (canal IN ('whatsapp','instagram'));
-- Verificación: debe devolver 3 filas.
SELECT column_name FROM information_schema.columns WHERE table_name='agent_chats' AND column_name IN ('canal','usuario','contacto_id');
