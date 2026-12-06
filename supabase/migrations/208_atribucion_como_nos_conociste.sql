-- 208: "¿Cómo nos conociste?" por cliente. Aditiva y re-ejecutable.
-- (El origen por anuncio ya se guarda en clients.first_ad_attribution y appointments.ad_attribution, migración 112.)
ALTER TABLE clients ADD COLUMN IF NOT EXISTS heard_from text;

-- Verificación
SELECT count(*) AS clientes, count(heard_from) AS con_respuesta FROM clients;
