-- RF-20: distinguir una validación real de una simulada en el historial de la factura.
ALTER TABLE public.facturas ADD COLUMN IF NOT EXISTS fuente_validacion varchar(20);
