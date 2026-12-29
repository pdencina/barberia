-- 231: cómo habla el agente inteligente de cada negocio. Aditiva y re-ejecutable. Sin ella, todos hablan cercano (igual que hoy).
ALTER TABLE public.agent_ai_context ADD COLUMN IF NOT EXISTS tono text NOT NULL DEFAULT 'cercano';
ALTER TABLE public.agent_ai_context DROP CONSTRAINT IF EXISTS agent_ai_context_tono_check;
ALTER TABLE public.agent_ai_context ADD CONSTRAINT agent_ai_context_tono_check CHECK (tono IN ('cercano', 'formal'));
-- Verificación: debe salir listo = 1.
SELECT count(*) AS listo FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'agent_ai_context' AND column_name = 'tono';
