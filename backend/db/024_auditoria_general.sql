BEGIN;

CREATE TABLE IF NOT EXISTS lexinorma_private.auditoria_general (
  id_evento bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor bigint REFERENCES public.usuarios(id_usuario),
  accion text NOT NULL CHECK (accion IN ('inicio_sesion', 'acceso_fallido', 'cierre_sesion', 'apertura_cita')),
  recurso text NOT NULL,
  ip inet,
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE lexinorma_private.auditoria_general ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lexinorma_private.auditoria_general FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION lexinorma_private.proteger_auditoria_general()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'La bitacora de auditoria solo admite inserciones';
END;
$$;

DROP TRIGGER IF EXISTS auditoria_general_solo_insercion ON lexinorma_private.auditoria_general;
CREATE TRIGGER auditoria_general_solo_insercion
BEFORE UPDATE OR DELETE OR TRUNCATE ON lexinorma_private.auditoria_general
FOR EACH STATEMENT EXECUTE FUNCTION lexinorma_private.proteger_auditoria_general();

COMMIT;
