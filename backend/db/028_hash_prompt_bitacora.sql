BEGIN;

-- Hash SHA-256 del prompt enviado al modelo (RF-28), para reconstruir y comparar la ejecución.
ALTER TABLE public.bitacoras_agentes
  ADD COLUMN IF NOT EXISTS hash_prompt char(64) NULL CHECK (hash_prompt ~ '^[0-9a-f]{64}$');

COMMIT;
