-- RF-25 y RF-27. Registrar la entrega simulada junto con el cambio de estado.
-- Una marca transaccional por registro representa la entrega en el buzón simulado.
ALTER TABLE public.facturas ADD COLUMN IF NOT EXISTS aviso_demo_en timestamptz;

ALTER TABLE public.solicitudes_eliminacion_datos
  ADD COLUMN IF NOT EXISTS es_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS aviso_demo_en timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS solicitudes_baja_demo_usuario
  ON public.solicitudes_eliminacion_datos (id_usuario) WHERE es_demo;

-- RF-26 ya cuenta con UNIQUE (fecha) en tipos_cambio_bccr.
