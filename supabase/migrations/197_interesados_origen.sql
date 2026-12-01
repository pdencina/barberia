-- 197: de que anuncio viene un interesado (Meta lo informa en el primer mensaje de quien llega desde un anuncio). Aditiva y re-ejecutable.
ALTER TABLE agent_leads ADD COLUMN IF NOT EXISTS origen text;

-- Verificacion: debe mostrar la columna "origen".
SELECT column_name FROM information_schema.columns WHERE table_name = 'agent_leads' AND column_name = 'origen';
