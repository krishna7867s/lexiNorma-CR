-- SINALEVI publica el Código Penal de 1880 en la colección NOVIGEN.
-- Referencia oficial: https://www.pgrweb.go.cr/DOCS/NORMAS/1/NOVIGEN/L/1880-1889/1880/1C8A/FA29E.HTML
-- Corrige únicamente la ficha SCIJ 7306; conserva el texto como referencia histórica.
UPDATE public.catalogo_leyes
SET estado = 'derogada'
WHERE scij_id = 7306
  AND identificador = 'Ley N° 0'
  AND titulo ILIKE '%Código Penal%1880%'
  AND estado = 'vigente';
