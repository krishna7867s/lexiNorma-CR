BEGIN;

CREATE TABLE IF NOT EXISTS lexinorma_private.facturas_correo (
  huella text PRIMARY KEY CHECK (huella ~ '^[0-9a-f]{64}$'),
  id_factura bigint NOT NULL UNIQUE REFERENCES public.facturas(id_factura),
  recibido_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE lexinorma_private.facturas_correo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.facturas_correo FROM PUBLIC, anon, authenticated;

COMMIT;
