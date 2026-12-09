BEGIN;

UPDATE public.tickets_consultas SET estado = 'en_atencion' WHERE estado = 'en_revision';

ALTER TABLE public.tickets_consultas
  ALTER COLUMN estado SET DEFAULT 'nuevo',
  ADD CONSTRAINT tickets_consultas_estado_check
    CHECK (estado IN ('nuevo', 'en_atencion', 'respondido', 'cerrado'));

COMMIT;
