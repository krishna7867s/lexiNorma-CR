BEGIN;

CREATE TABLE IF NOT EXISTS public.respuestas_tickets (
  id_respuesta bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_ticket bigint NOT NULL REFERENCES public.tickets_consultas(id_ticket) ON DELETE RESTRICT,
  id_usuario bigint NULL REFERENCES public.usuarios(id_usuario),
  respuesta text NOT NULL CHECK (length(respuesta) BETWEEN 1 AND 3000),
  creada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT respuestas_tickets_ticket_fecha_key UNIQUE (id_ticket, creada_en)
);

ALTER TABLE public.respuestas_tickets
  DROP CONSTRAINT IF EXISTS respuestas_tickets_id_usuario_fkey,
  ADD CONSTRAINT respuestas_tickets_id_usuario_fkey
    FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_respuestas_tickets_ticket_fecha
  ON public.respuestas_tickets (id_ticket, creada_en, id_respuesta);

ALTER TABLE public.respuestas_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.respuestas_tickets FROM PUBLIC, anon, authenticated;

INSERT INTO public.respuestas_tickets (id_ticket, id_usuario, respuesta, creada_en)
SELECT id_ticket, respondido_por, respuesta_enviada, COALESCE(respondido_en, creado_en)
FROM public.tickets_consultas
WHERE respuesta_enviada IS NOT NULL
ON CONFLICT (id_ticket, creada_en) DO NOTHING;

CREATE OR REPLACE FUNCTION lexinorma_private.proteger_respuestas_tickets()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'El historial de respuestas de tickets solo admite inserciones';
END;
$$;

DROP TRIGGER IF EXISTS respuestas_tickets_solo_insercion ON public.respuestas_tickets;
CREATE TRIGGER respuestas_tickets_solo_insercion
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.respuestas_tickets
FOR EACH STATEMENT EXECUTE FUNCTION lexinorma_private.proteger_respuestas_tickets();

COMMIT;
