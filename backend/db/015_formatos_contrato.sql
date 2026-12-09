BEGIN;

ALTER TABLE lexinorma_private.contratos_pdf
  ADD COLUMN IF NOT EXISTS formato text NOT NULL DEFAULT 'pdf'
  CHECK (formato IN ('pdf', 'docx', 'txt'));

COMMIT;
